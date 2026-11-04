import { useEffect, useRef } from "react";
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

export type Head = {
  x: number;
  y: number;
  z: number;
  detected: boolean;
  eyes: [number, number][];
};

const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.0/wasm";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

const HFOV = 60;
const IPD = 6.3;

export function useHeadTracking(enabled: boolean) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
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
      });
      if (stopped) return cleanup();

      // ogniskowa kamerki w pikselach
      const f = video.videoWidth / 2 / Math.tan((HFOV * Math.PI) / 360);
      let lastTime = -1;

      const loop = () => {
        if (stopped) return;
        if (video.currentTime !== lastTime) {
          lastTime = video.currentTime;
          const face = landmarker!.detectForVideo(video, performance.now()).faceLandmarks[0];

          if (face) {
            const r = face[468];
            const l = face[473];
            const vw = video.videoWidth, vh = video.videoHeight;

            const dPx = Math.hypot((l.x - r.x) * vw, (l.y - r.y) * vh);
            const z = (f * IPD) / dPx;
            const cx = ((l.x + r.x) / 2 - 0.5) * vw;
            const cy = ((l.y + r.y) / 2 - 0.5) * vh;

            head.current = {
              x: (-cx * z) / f,
              y: (-cy * z) / f,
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