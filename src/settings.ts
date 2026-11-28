import type { WeatherKind } from "./lib/weather";

export type Settings = {
  screenW: number; // szerokość ekranu
  screenH: number; // wysokość ekranu
  camOffsetY: number; // ile cm nad ekranem jest kamerka
  smoothing: number; // wygładzenie
  distScale: number; // współczynnik z kalibracji
  calibDist: number; // odległość przy kalibracji
  calibrated: boolean;
  stereo: boolean; // tryb 3D
  swapColors: boolean; // zamiana oczu, gdy czerwone szkło jest na prawym oku
  ipd: number; // rozstaw oczu
  stereoStrength: number; // jak mocno rozsunięte są obrazy dla oczu
  leakRed: number; // ile obrazu turkusowego przebija przez czerwone szkło
  leakCyan: number; // ile obrazu czerwonego przebija przez niebieskie szkło
  ghostTest: boolean; // ekran dopasowania kolorów (nie jest zapamiętywany)
  sceneId: string;
  showRoom: boolean;
  showCamera: boolean;
  motionScale: number;
  photoZoom: number;
  photoTilt: number;
  weatherMode: "live" | WeatherKind; // pogoda na żywo albo ustawiona ręcznie
  timeMode: "live" | "day" | "night";
  quality: "auto" | "high" | "low";
  anaglyphMode: "dubois" | "simple" | "gray";
};

export const DEFAULT_SETTINGS: Settings = {
  screenW: 34.5,
  screenH: 19.4,
  camOffsetY: 1,
  smoothing: 0.3,
  distScale: 1,
  calibDist: 60,
  calibrated: false,
  stereo: false,
  swapColors: false,
  ipd: 6.3,
  stereoStrength: 0.5,
  leakRed: 0,
  leakCyan: 0,
  ghostTest: false,
  sceneId: "city",
  showRoom: false,
  showCamera: true,
  motionScale: 0.3,
  photoZoom: 1,
  photoTilt: 0.5,
  weatherMode: "live",
  timeMode: "live",
    quality: "auto",
      anaglyphMode: "dubois",
  
};

const KEY = "wirtualne-okno-settings";

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw), ghostTest: false };
  } catch {
    // brak dostępu do localStorage
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
  }
}