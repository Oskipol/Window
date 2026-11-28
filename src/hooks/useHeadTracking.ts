import { useEffect, useRef } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";
import { isLowQuality } from "../lib/gpu";
import type { Settings } from "../settings";

export type Head = {
  x: number; // cm, + w prawo (z punktu widzenia użytkownika)
  y: number; // cm, + w górę
  z: number; // cm, odległość od kamerki
  detected: boolean;
  eyes: [number, number][]; // pozycje oczu na obrazie (0..1), do podglądu
};

// Wersja MUSI być taka sama jak w package.json (sprawdź: npm ls @mediapipe/tasks-vision)
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

const HFOV = 60; // kąt widzenia kamerki w poziomie (stopnie), typowo 55-70
const IPD = 6.3; // średni rozstaw źrenic w cm

export function useHeadTracking(enabled: boolean, quality: Settings["quality"]) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  // jakość w refie, żeby zmiana w ustawieniach działała od razu, bez restartu kamerki
  const lowRef = useRef(isLowQuality(quality));
  lowRef.current = isLowQuality(quality);
  const head = useRef<Head>({ x: 0, y: 0, z: 60, detected: false, eyes: [] });

  useEffect(() => {
    if (!enabled) return;
    let stopped = false;
    let raf = 0;
    let stream: MediaStream | null = null;
    let landmarker: FaceLandmarker | null = null;

    const cleanup = () => {
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      landmarker?.close();
    };

    (async () => {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user" },
      });
      if (stopped) return cleanup();

      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      videoRef.current = video;

      const fileset = await FilesetResolver.forVisionTasks(WASM);
      landmarker = await FaceLandmarker.createFromOptions(fileset, {
        // niska jakość: twarz liczy procesor, bo karta jest zajęta rysowaniem sceny
        // (zmiana działa po ponownym włączeniu kamerki / odświeżeniu strony)
        baseOptions: { modelAssetPath: MODEL, delegate: lowRef.current ? "CPU" : "GPU" },
        runningMode: "VIDEO",
        numFaces: 1,
      });
      if (stopped) return cleanup();

      // ogniskowa kamerki w pikselach
      const f = video.videoWidth / 2 / Math.tan((HFOV * Math.PI) / 360);
      let lastTime = -1;
      let lastDetect = 0;

      const loop = () => {
        if (stopped) return;
        // niska jakość: twarz wykrywamy 15 razy na sekundę zamiast przy każdej klatce kamerki
        const nowMs = performance.now();
        const minGap = lowRef.current ? 1000 / 15 : 0;
        if (video.currentTime !== lastTime && nowMs - lastDetect >= minGap) {
          lastTime = video.currentTime;
          lastDetect = nowMs;
          const face = landmarker!.detectForVideo(video, performance.now()).faceLandmarks[0];

          if (face) {
            const r = face[468]; // środek prawej tęczówki
            const l = face[473]; // środek lewej tęczówki
            const vw = video.videoWidth, vh = video.videoHeight;

            const dPx = Math.hypot((l.x - r.x) * vw, (l.y - r.y) * vh);
            const z = (f * IPD) / dPx;
            const cx = ((l.x + r.x) / 2 - 0.5) * vw;
            const cy = ((l.y + r.y) / 2 - 0.5) * vh;

            head.current = {
              x: (-cx * z) / f, // obraz z kamerki jest odwrócony
              y: (-cy * z) / f, // na obrazie y rośnie w dół
              z,
              detected: true,
              eyes: [[r.x, r.y], [l.x, l.y]],
            };
          } else {
            head.current.detected = false;
          }
        }
        raf = requestAnimationFrame(loop);
      };
      loop();
    })().catch((e) => console.error("Head tracking error:", e));

    return () => {
      stopped = true;
      cleanup();
    };
  }, [enabled]);

  return { head, videoRef };
}