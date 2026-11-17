import { useEffect, useRef } from "react";
import * as THREE from "three";
import GUI from "lil-gui";
import { SparkRenderer, SplatMesh } from "@sparkjsdev/spark";
import type { Head } from "../hooks/useHeadTracking";
import { applyOffAxis } from "../lib/offAxis";
import { makeRoom } from "../lib/room";

type Props = { head: { current: Head } };

const DEFAULT_EYE = new THREE.Vector3(0, 0, 60); // gdy brak twarzy

export default function WindowView({ head }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    // wszystko w centymetrach; ekran leży w z = 0, scena jest za nim (z < 0)
    const s = {
      screenW: 34.5,     // szerokość ekranu w cm (zmierz linijką!)
      screenH: 19.4,     // wysokość ekranu w cm
      camOffsetY: 1,     // ile cm nad ekranem jest kamerka
      smoothing: 0.3,    // 0.1 = bardzo gładko, 1 = bez wygładzania
      distScale: 1,      // ustawiane przez kalibrację
      calibDist: 60,     // na jakiej odległości siedzisz przy kalibracji
      showRoom: true,
      calibrate() {
        if (head.current.detected) s.distScale = s.calibDist / head.current.z;
        gui.controllersRecursive().forEach((c) => c.updateDisplay());
      },
    };

    const gui = new GUI({ title: "Ustawienia" });
    gui.add(s, "screenW", 20, 80, 0.1).name("Szerokość ekranu [cm]");
    gui.add(s, "screenH", 10, 50, 0.1).name("Wysokość ekranu [cm]");
    gui.add(s, "camOffsetY", 0, 5, 0.1).name("Kamerka nad ekranem [cm]");
    gui.add(s, "smoothing", 0.05, 1, 0.01).name("Wygładzanie");
    gui.add(s, "calibDist", 30, 120, 1).name("Odległość kalibracji [cm]");
    gui.add(s, "calibrate").name("Kalibruj");
    gui.add(s, "distScale").name("Skala (z kalibracji)").disable();
    const roomCtrl = gui.add(s, "showRoom").name("Pokaż siatkę");

    const canvas = canvasRef.current!;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false });
    renderer.setPixelRatio(window.devicePixelRatio);
    renderer.setSize(window.innerWidth, window.innerHeight);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera();
    scene.add(new SparkRenderer({ renderer }));

    const room = makeRoom(s.screenW, s.screenH, 50);
    scene.add(room);
    roomCtrl.onChange((v: boolean) => (room.visible = v));

    const splat = new SplatMesh({
      url: "https://sparkjs.dev/assets/splats/butterfly.spz",
    });
    splat.quaternion.set(1, 0, 0, 0);
    splat.scale.setScalar(12);
    splat.position.set(0, 0, -20);
    scene.add(splat);

    const onResize = () => renderer.setSize(window.innerWidth, window.innerHeight);
    window.addEventListener("resize", onResize);

    const eye = DEFAULT_EYE.clone();
    const target = new THREE.Vector3();

    renderer.setAnimationLoop(() => {
      const h = head.current;
      if (h.detected) {
        // pozycja względem kamerki -> względem środka ekranu
        target.set(
          h.x * s.distScale,
          h.y * s.distScale + s.screenH / 2 + s.camOffsetY,
          h.z * s.distScale,
        );
      } else {
        target.copy(DEFAULT_EYE);
      }
      eye.lerp(target, s.smoothing);

      // fizyczny rozmiar okna przeglądarki w cm (działa też poza pełnym ekranem)
      const w = (s.screenW * window.innerWidth) / window.screen.width;
      const hh = (s.screenH * window.innerHeight) / window.screen.height;

      applyOffAxis(camera, eye, w, hh);
      renderer.render(scene, camera);
    });

    return () => {
      renderer.setAnimationLoop(null);
      window.removeEventListener("resize", onResize);
      gui.destroy();
      renderer.dispose();
    };
  }, [head]);

  return <canvas ref={canvasRef} style={{ display: "block" }} />;
}