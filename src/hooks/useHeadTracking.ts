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
const EYE_SPAN = 9.0; // średni rozstaw zewnętrznych kącików oczu w cm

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
        baseOptions: { modelAssetPath: MODEL, delegate: "GPU" },
        runningMode: "VIDEO",
        numFaces: 1,
        minFaceDetectionConfidence: 0.3,
        minFacePresenceConfidence: 0.3,
        minTrackingConfidence: 0.3,
        outputFacialTransformationMatrixes: true, // macierz obrotu głowy (do poprawki na obrót)
      });
      if (stopped) return cleanup();

      // ogniskowa kamerki w pikselach
      const f = video.videoWidth / 2 / Math.tan((HFOV * Math.PI) / 360);
      let lastTime = -1;
      let lastDetect = 0;

      const loop = () => {
        if (stopped) return;
        // niska jakość: twarz wykrywamy 10 razy na sekundę zamiast przy każdej klatce kamerki
        const nowMs = performance.now();
        const minGap = lowRef.current ? 1000 / 10 : 0;
        if (video.currentTime !== lastTime && nowMs - lastDetect >= minGap) {
          lastTime = video.currentTime;
          lastDetect = nowMs;
          const res = landmarker!.detectForVideo(video, performance.now());
          const face = res.faceLandmarks[0];

          if (face) {
            const vw = video.videoWidth, vh = video.videoHeight;
            // kąciki oczu: zewnętrzne 33 i 263, wewnętrzne 133 i 362
            const outR = face[33], outL = face[263], inR = face[133], inL = face[362];

            // obrót głowy w bok
            const m = res.facialTransformationMatrixes?.[0]?.data;
            const yaw = m ? Math.atan2(m[8], m[10]) : 0;
            const cosYaw = Math.max(Math.cos(yaw), 0.5);

            // rozstaw kącików na obrazie, poprawiony o obrót głowy
            const dPx = Math.hypot((outL.x - outR.x) * vw, (outL.y - outR.y) * vh) / cosYaw;
            const z = (f * EYE_SPAN) / dPx;

            // środek między oczami ze wszystkich 4 kącików
            const mx = (outR.x + outL.x + inR.x + inL.x) / 4;
            const my = (outR.y + outL.y + inR.y + inL.y) / 4;
            const cx = (mx - 0.5) * vw;
            const cy = (my - 0.5) * vh;

            head.current = {
              x: (-cx * z) / f, // obraz z kamerki jest odwrócony
              y: (-cy * z) / f, // na obrazie y rośnie w dół
              z,
              detected: true,
              eyes: [[(outR.x + inR.x) / 2, (outR.y + inR.y) / 2], [(outL.x + inL.x) / 2, (outL.y + inL.y) / 2]],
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