import { useEffect, useRef } from "react";
import { isLowQuality } from "../lib/gpu";
import type { FaceResult } from "../lib/faceWorker";
import type { Settings } from "../settings";

export type Head = {
  x: number; // cm, + w prawo (z punktu widzenia użytkownika)
  y: number; // cm, + w górę
  z: number; // cm, odległość od kamerki
  detected: boolean;
  eyes: [number, number][]; // pozycje oczu na obrazie (0..1), do podglądu
};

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
    // śledzenie twarzy liczy się w osobnym wątku, żeby nie blokować rysowania
    const worker = new Worker(new URL("../lib/faceWorker.ts", import.meta.url), { type: "module" });
    let ready = false;
    worker.addEventListener("message", (e) => {
      if (e.data.type === "ready") ready = true;
    });
        worker.onerror = (e) => console.error("Face worker crashed:", e.message, e);

    const cleanup = () => {
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((t) => t.stop());
      worker.terminate();
    };

    (async () => {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: "user", frameRate: { ideal: 60 } },
      });
      if (stopped) return cleanup();

      const video = document.createElement("video");
      video.srcObject = stream;
      video.muted = true;
      video.playsInline = true;
      await video.play();
      videoRef.current = video;

      // ogniskowa kamerki w pikselach
      const f = video.videoWidth / 2 / Math.tan((HFOV * Math.PI) / 360);
      let busy = false; // worker liczy klatkę, nie wysyłamy następnej
      let lastTime = -1;
      let lastDetect = 0;

      worker.onmessage = (e: MessageEvent<{ type: string; message?: string } & FaceResult>) => {
        const d = e.data;
        if (d.type === "ready") ready = true;
        if (d.type === "error") console.error("Head tracking error:", d.message);
        if (d.type !== "result") return;
        busy = false;

        if (!d.pts) {
          head.current.detected = false;
          return;
        }
        const vw = video.videoWidth, vh = video.videoHeight;
        const [outR, outL, inR, inL] = d.pts;

        // obrót głowy w bok
        const yaw = d.m ? Math.atan2(d.m[8], d.m[10]) : 0;
        const cosYaw = Math.max(Math.cos(yaw), 0.5);

        // rozstaw kącików na obrazie, poprawiony o obrót głowy
        const dPx = Math.hypot((outL[0] - outR[0]) * vw, (outL[1] - outR[1]) * vh) / cosYaw;
        const z = (f * EYE_SPAN) / dPx;

        // środek między oczami ze wszystkich 4 kącików
        const mx = (outR[0] + outL[0] + inR[0] + inL[0]) / 4;
        const my = (outR[1] + outL[1] + inR[1] + inL[1]) / 4;
        const cx = (mx - 0.5) * vw;
        const cy = (my - 0.5) * vh;

        head.current = {
          x: (-cx * z) / f, // obraz z kamerki jest odwrócony
          y: (-cy * z) / f, // na obrazie y rośnie w dół
          z,
          detected: true,
          eyes: [[(outR[0] + inR[0]) / 2, (outR[1] + inR[1]) / 2], [(outL[0] + inL[0]) / 2, (outL[1] + inL[1]) / 2]],
        };
      };

      const loop = () => {
        if (stopped) return;
        // niska jakość: twarz wykrywamy 10 razy na sekundę zamiast przy każdej klatce kamerki
        const nowMs = performance.now();
        const minGap = lowRef.current ? 1000 / 10 : 0;
        if (ready && !busy && video.currentTime !== lastTime && nowMs - lastDetect >= minGap) {
          lastTime = video.currentTime;
          lastDetect = nowMs;
          busy = true;
          // kopia klatki kamerki, przekazana do workera bez kopiowania pamięci
          createImageBitmap(video)
            .then((bmp) => worker.postMessage({ bmp, t: nowMs }, [bmp]))
            .catch(() => (busy = false));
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