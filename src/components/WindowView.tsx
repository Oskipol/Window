import { useEffect, useRef } from "react";
import * as THREE from "three";
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";
import type { Head } from "../hooks/useHeadTracking";
import type { Settings } from "../settings";
import { SCENES } from "../scenes";
import { applyOffAxis } from "../lib/offAxis";
import { makeRoom } from "../lib/room";
import { Anaglyph } from "../lib/anaglyph";
import { WeatherFx } from "../lib/weatherFx";
import type { Weather } from "../lib/weather";

type Props = {
  head: { current: Head };
  settingsRef: { current: Settings };
  weatherRef: { current: Weather };
  // te ustawienia zmieniają zawartość sceny, więc są osobnymi propsami
  sceneId: string;
  screenW: number;
  screenH: number;
  showRoom: boolean;
};

const DEFAULT_EYE = new THREE.Vector3(0, 0, 60);
const ROOM_DEPTH = 50;

export default function WindowView({ head, settingsRef, weatherRef, sceneId, screenW, screenH, showRoom }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const splatRef = useRef<SplatMesh | null>(null);

  // 1. Renderer, kamery i pętla rysowania (tworzone raz)
  useEffect(() => {
    const canvas = canvasRef.current!;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1));

    const scene = new THREE.Scene();
    sceneRef.current = scene;
    scene.add(new SparkRenderer({ renderer }));

    const camera = new THREE.PerspectiveCamera();
    const camLeft = new THREE.PerspectiveCamera();
    const camRight = new THREE.PerspectiveCamera();
    const anaglyph = new Anaglyph();
    const weatherFx = new WeatherFx();
    scene.add(weatherFx.group);
    const clock = new THREE.Clock();

    const onResize = () => {
      renderer.setSize(window.innerWidth, window.innerHeight);
      const size = renderer.getDrawingBufferSize(new THREE.Vector2());
      anaglyph.setSize(Math.round(size.x * 0.75), Math.round(size.y * 0.75));
    };
    onResize();
    window.addEventListener("resize", onResize);

    const eye = DEFAULT_EYE.clone();
    const target = DEFAULT_EYE.clone();
    const eyeL = new THREE.Vector3();
    const eyeR = new THREE.Vector3();

    renderer.setAnimationLoop(() => {
      const s = settingsRef.current;
      const h = head.current;

      // pogoda: deszcz, śnieg, mgła, pioruny i jasność sceny
      const dt = Math.min(clock.getDelta(), 0.1);
      weatherFx.update(dt, weatherRef.current);
      splatRef.current?.recolor.setScalar(weatherFx.light);

      // brak twarzy: target się nie zmienia, kamera zostaje w ostatniej pozycji
      if (h.detected) {
        target.set(
          h.x * s.distScale,
          h.y * s.distScale + s.screenH / 2 + s.camOffsetY,
          h.z * s.distScale,
        );
      }
      eye.lerp(target, s.smoothing);

      // fizyczny rozmiar okna przeglądarki w cm (działa też poza pełnym ekranem)
      const w = (s.screenW * window.innerWidth) / window.screen.width;
      const hh = (s.screenH * window.innerHeight) / window.screen.height;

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
      renderer.dispose();
      sceneRef.current = null;
    };
  }, [head, settingsRef, weatherRef]);

  // Siatka 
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

  // Skan wybranej sceny
  useEffect(() => {
    const scene = sceneRef.current;
    const def = SCENES.find((d) => d.id === sceneId) ?? SCENES[0];
    if (!scene || !def.url) return;
    const splat = new SplatMesh({ url: def.url });
    if (def.flip) splat.quaternion.set(1, 0, 0, 0);
    splat.scale.setScalar(def.scale);
    splat.position.set(...def.position);
    scene.add(splat);
    splatRef.current = splat;
    return () => {
      splatRef.current = null;
      scene.remove(splat);
      splat.dispose();
    };
  }, [sceneId]);

  return <canvas ref={canvasRef} className="scene-canvas" />;
}