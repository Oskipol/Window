// Śledzenie twarzy w osobnym wątku (Web Worker).
// MediaPipe po każdej klatce czeka, aż karta graficzna skończy (readPixels).
// W głównym wątku to czekanie blokowało rysowanie sceny, tutaj blokuje tylko ten wątek.
import { FaceLandmarker, FilesetResolver } from "@mediapipe/tasks-vision";

// Wersja MUSI być taka sama jak w package.json (sprawdź: npm ls @mediapipe/tasks-vision)
const WASM = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const MODEL =
  "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

// kąciki oczu: zewnętrzne 33 i 263, wewnętrzne 133 i 362
const IDS = [33, 263, 133, 362];

export type FaceResult = {
  pts: [number, number][] | null; // 4 kąciki (0..1) albo null, gdy nie ma twarzy
  m: number[] | null; // macierz obrotu głowy 4x4
};

let lm: FaceLandmarker | null = null;

async function init() {
  // true = wersja wasm jako moduł (w workerze typu module nie ma importScripts)
  const fileset = await FilesetResolver.forVisionTasks(WASM, true);
  const make = (delegate: "GPU" | "CPU") =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: MODEL, delegate },
      canvas: delegate === "GPU" ? new OffscreenCanvas(1, 1) : undefined,
      runningMode: "VIDEO",
      numFaces: 1,
      minFaceDetectionConfidence: 0.3,
      minFacePresenceConfidence: 0.3,
      minTrackingConfidence: 0.3,
      outputFacialTransformationMatrixes: true,
    });
  try {
    lm = await make("GPU");
  } catch (err) {
    // np. słaba karta albo brak WebGL w workerze: liczymy na procesorze
    postMessage({ type: "error", message: "GPU nie działa, przechodzę na CPU: " + String(err) });
    lm = await make("CPU");
  }
  postMessage({ type: "ready" });
}

self.onmessage = (e: MessageEvent<{ bmp: ImageBitmap; t: number }>) => {
  const { bmp, t } = e.data;
  if (!lm) return bmp.close();
  try {
    const res = lm.detectForVideo(bmp, t);
    const face = res.faceLandmarks[0];
    const out: FaceResult = {
      pts: face ? IDS.map((i) => [face[i].x, face[i].y] as [number, number]) : null,
      m: res.facialTransformationMatrixes?.[0]?.data ?? null,
    };
    postMessage({ type: "result", ...out });
  } catch (err) {
    postMessage({ type: "error", message: String(err) });
    postMessage({ type: "result", pts: null, m: null }); // odblokowuje wysyłanie następnych klatek
  } finally {
    bmp.close();
  }
};

init().catch((err) => postMessage({ type: "error", message: String(err) }));