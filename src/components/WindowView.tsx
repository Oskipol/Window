import { useEffect, useRef } from "react";
import * as THREE from "three";
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";
import type { Head } from "../hooks/useHeadTracking";
import type { Settings } from "../settings";
import { SCENES, type SceneDef } from "../scenes";
import { applyOffAxis } from "../lib/offAxis";
import { makeRoom } from "../lib/room";
import { Anaglyph } from "../lib/anaglyph";
import { WeatherFx, type WeatherVolume } from "../lib/weatherFx";
import { OneEuro } from "../lib/oneEuro";
import { WeatherGrade } from "../lib/weatherGrade";
import { RoomModel } from "../lib/roomModel";
import type { Weather } from "../lib/weather";
import { Dust } from "../lib/dust";
import { Ivy } from "../lib/ivy";
import { isLowQuality, isWeakGpu } from "../lib/gpu";

type Props = {
  head: { current: Head };
  settingsRef: { current: Settings };
  weatherRef: { current: Weather };
  sceneId: string;
  quality: Settings["quality"];
  screenW: number;
  screenH: number;
  showRoom: boolean;
  photoZoom: number;
  photoTilt: number;
};

const DEFAULT_EYE = new THREE.Vector3(0, 0, 60);
// martwa strefa: zmiany mniejsze niż tyle cm to szum kamerki, nie ruch głowy
const DEAD_XY = 0.4;
const DEAD_Z = 1.5;

const follow = (cur: number, raw: number, dead: number) =>
  raw - cur > dead ? raw - dead : cur - raw > dead ? raw + dead : cur;
const ROOM_DEPTH = 50;


const X_AXIS = new THREE.Vector3(1, 0, 0);

function placeSplat(splat: THREE.Object3D, def: SceneDef, s: Settings) {
  if (def.photo) {
    const { tanX, tanY, near } = def.photo;
    const d = Math.max(s.screenW / 2 / tanX, s.screenH / 2 / tanY) * s.photoZoom;
    const scale = (d + 1) / near;
    splat.position.set(0, 0, d);
    splat.scale.setScalar(scale);
    // ile zdjęcia w pionie nie mieści się w oknie 
    const spare = Math.max(0, Math.atan(tanY) - Math.atan(s.screenH / 2 / d));
    const tilt = spare * 0.9 * s.photoTilt;
    splat.quaternion.setFromAxisAngle(X_AXIS, Math.PI + tilt);
  } else {
    splat.position.set(...(def.position ?? [0, 0, 0]));
    splat.scale.setScalar(def.scale ?? 1);
    if (def.flip) splat.quaternion.set(1, 0, 0, 0);
  }
}

// Gdzie ma padać
function weatherVolume(splat: SplatMesh | null, def: SceneDef, s: Settings): WeatherVolume {
  if (def.photo && splat) {
    const p = def.photo;
    const o = p.opening ?? { x0: -p.tanX, x1: p.tanX, y0: -p.tanY, y1: p.tanY };
    const outside = p.outside ?? p.near * 1.5;
    return {
      position: splat.position.clone(),
      quaternion: splat.quaternion.clone(),
      scale: splat.scale.x,
      ...o,
      near: outside,
      far: outside * 7,
      fogFar: outside * 40,
      wall: p.near * 1.05, // rama i ściana są tuż za najbliższym punktem zdjęcia
    };
  }
  const tx = (s.screenW / 2 / DEFAULT_EYE.z) * 1.3;
  const ty = (s.screenH / 2 / DEFAULT_EYE.z) * 1.3;
  return {
    position: DEFAULT_EYE.clone(),
    quaternion: new THREE.Quaternion().setFromAxisAngle(X_AXIS, Math.PI),
    scale: 1,
    x0: -tx, x1: tx, y0: -ty, y1: ty,
    near: DEFAULT_EYE.z + 2,
    far: DEFAULT_EYE.z + 90,
    fogFar: DEFAULT_EYE.z + 90,
  };
}

export default function WindowView({ head, settingsRef, weatherRef, sceneId, quality, screenW, screenH, showRoom, photoZoom, photoTilt }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const splatRef = useRef<SplatMesh | null>(null);
  const roomRef = useRef<RoomModel | null>(null);
  const weatherRef2 = useRef<WeatherFx | null>(null);
  const gradeRef = useRef<WeatherGrade | null>(null);

  // 1. Renderer, kamery i pętla rysowania
  useEffect(() => {
    const canvas = canvasRef.current!;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    const spark = new SparkRenderer({
      renderer,
      blurAmount: 0.3, // bez dodatkowego rozmycia plamek
      focalAdjustment: 1.0, // trochę ostrzejsze plamki
      minSortIntervalMs: isWeakGpu() ? 100 : 0,
    });
    spark.renderOrder = -1;
    scene.add(spark);

    const camera = new THREE.PerspectiveCamera();
    const camLeft = new THREE.PerspectiveCamera();
    const camRight = new THREE.PerspectiveCamera();
    const anaglyph = new Anaglyph();
    const weatherFx = new WeatherFx();
    weatherRef2.current = weatherFx;
    scene.add(weatherFx.object);
    const dust = new Dust();
    scene.add(dust.object);
        const ivy = new Ivy(`${import.meta.env.BASE_URL}scenes/ivy.png`);
    scene.add(ivy.object);
    // filtr One Euro dla każdej osi pozycji oka
    const filters = [new OneEuro(), new OneEuro(), new OneEuro()];
    filters[0].beta = filters[1].beta = 0.01;
    filters[2].beta = 0.003;
    const clock = new THREE.Clock();

    const onResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      anaglyph.setSize(size.x, size.y);
    };
    onResize();
    window.addEventListener("resize", onResize);
    let lastQuality = ""; // do zmiany rozdzielczości rysowania po zmianie jakości
    const eye = DEFAULT_EYE.clone();
    let restY: number | null = null;
    const head3 = DEFAULT_EYE.clone(); // pozycja głowy po martwej strefie
    const target = DEFAULT_EYE.clone();
    const eyeL = new THREE.Vector3();
    const eyeR = new THREE.Vector3();

    renderer.setAnimationLoop(() => {
      const s = settingsRef.current;
      const h = head.current;
            // rozdzielczość rysowania: niska jakość 1×, wysoka do 2× (ostrzej na ekranach HiDPI)
      if (s.quality !== lastQuality) {
        lastQuality = s.quality;
        renderer.setPixelRatio(isLowQuality(s.quality) ? 1 : Math.min(window.devicePixelRatio, 2));
        onResize();
      }

      // pogoda: deszcz, śnieg, mgła, pioruny i jasność sceny
      const dt = Math.min(clock.getDelta(), 0.1);
      weatherFx.update(dt, weatherRef.current);
      const splat = splatRef.current;
      roomRef.current?.setGrade(weatherFx.grade);
      if (splat && gradeRef.current) {
        // scena ze zdjęcia: pogoda zmienia kolory zależnie od głębokości
        if (gradeRef.current.set(weatherFx.grade)) splat.updateVersion();
      } else {
        splat?.recolor.setScalar(weatherFx.light);
      }

      // brak twarzy
      if (h.detected) {
        head3.set(
          follow(head3.x, h.x * s.distScale, DEAD_XY),
          follow(head3.y, h.y * s.distScale + s.screenH / 2 + s.camOffsetY, DEAD_XY),
          follow(head3.z, h.z * s.distScale, DEAD_Z),
        );
        // czułość
        target.set(head3.x * s.motionScale, head3.y * s.motionScale, head3.z);
                if (SCENES.find((d) => d.id === s.sceneId)?.photo) {
          // wysokość oczu
          restY = restY ?? head3.y;
          restY += (head3.y - restY) * Math.min(1, dt / 8);
          target.y = (head3.y - restY) * s.motionScale;
          const lim = s.screenW * 0.15;
          target.x = THREE.MathUtils.clamp(target.x, -lim, lim);
          target.y = THREE.MathUtils.clamp(target.y, -lim * 0.5, lim * 0.5);
          target.z = Math.max(target.z, 40);
        }
      }
      // wygładzanie
      const now = performance.now() / 1000;
      const base = 0.1 + s.smoothing * 2;
      filters[0].minCutoff = filters[1].minCutoff = base;
      filters[2].minCutoff = base * 0.5;
      eye.set(
        filters[0].filter(target.x, now),
        filters[1].filter(target.y, now),
        filters[2].filter(target.z, now),
      );
      

      // fizyczny rozmiar okna przeglądarki w cm
      const w = (s.screenW * window.innerWidth) / window.screen.width;
      const hh = (s.screenH * window.innerHeight) / window.screen.height;
      dust.setScreen(w, hh);
      dust.update(dt, weatherFx.grade);
      ivy.setScreen(w, hh);
      ivy.update(dt, weatherFx.grade);

      if (s.stereo) {
        // każde oko dostaje własną projekcję; siła 3D zmniejsza rozsunięcie oczu
        const half = (s.ipd * s.stereoStrength) / 2;
        eyeL.copy(eye).x -= half;
        eyeR.copy(eye).x += half;
        applyOffAxis(camLeft, eyeL, w, hh);
        applyOffAxis(camRight, eyeR, w, hh);
        anaglyph.render(renderer, scene, camLeft, camRight, {
          swap: s.swapColors,
          test: s.ghostTest,
          leakRed: s.leakRed,
          leakCyan: s.leakCyan,
          mode: s.anaglyphMode,
        });
      } else {
        applyOffAxis(camera, eye, w, hh);
        renderer.render(scene, camera);
      }
    });

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener("resize", onResize);
      anaglyph.dispose();
      weatherFx.dispose();
      dust.dispose();
      ivy.dispose();
      weatherRef2.current = null;
      renderer.dispose();
      sceneRef.current = null;
    };
  }, [head, settingsRef, weatherRef]);

  // 2. Siatka (zależy od rozmiaru ekranu)
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || !showRoom) return;
    const room = makeRoom(screenW, screenH, ROOM_DEPTH);
    scene.add(room);
    return () => {
      scene.remove(room);
      room.geometry.dispose();
      (room.material as THREE.Material).dispose();
    };
  }, [screenW, screenH, showRoom]);

  // 3. Skan wybranej sceny
  useEffect(() => {
    const scene = sceneRef.current;
    const def = SCENES.find((d) => d.id === sceneId) ?? SCENES[0];
    if (!scene || !def.url) return;
        // lżejsza wersja splata: wybrana w ustawieniach albo automatycznie przy słabej karcie
        const lite = isLowQuality(quality);
    // scena ze zdjęcia dostaje modyfikator pogody zależny od głębokości
    const grade = def.photo
      ? new WeatherGrade(def.photo.outside ?? def.photo.near * 1.5, def.photo.sky ?? def.photo.near * 60, def.room?.hideBelow)
      : null;
        const splat = new SplatMesh({ url: (lite && def.liteUrl) || def.url, objectModifier: grade?.modifier });
    gradeRef.current = grade;
    if (weatherRef2.current) weatherRef2.current.gradeMode = !!grade;
    placeSplat(splat, def, settingsRef.current);
    scene.add(splat);
    splatRef.current = splat;
    weatherRef2.current?.setVolume(weatherVolume(splat, def, settingsRef.current));
    // ściana z oknem jako model 3D
    const room = def.room ? new RoomModel(def.room) : null;
    if (room) {
      placeSplat(room.object, def, settingsRef.current);
      scene.add(room.object);
    }
    roomRef.current = room;
    return () => {
      if (room) {
        scene.remove(room.object);
        room.dispose();
      }
      roomRef.current = null;
      splatRef.current = null;
      gradeRef.current = null;
      if (weatherRef2.current) weatherRef2.current.gradeMode = false;
      scene.remove(splat);
      splat.dispose();
    };
  }, [sceneId, quality, settingsRef]);

  // 4. Po zmianie rozmiaru ekranu albo ustawień widoku przelicz położenie skanu
  useEffect(() => {
    const def = SCENES.find((d) => d.id === sceneId) ?? SCENES[0];
    // wartości bierzemy z propsów, bo settingsRef aktualizuje się dopiero chwilę później
    const s = { ...settingsRef.current, screenW, screenH, photoZoom, photoTilt };
    if (splatRef.current) placeSplat(splatRef.current, def, s);
    if (roomRef.current) placeSplat(roomRef.current.object, def, s);
    weatherRef2.current?.setVolume(weatherVolume(splatRef.current, def, s));
  }, [sceneId, screenW, screenH, photoZoom, photoTilt, settingsRef]);

  return <canvas ref={canvasRef} className="scene-canvas" />;
}
