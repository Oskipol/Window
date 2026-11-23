export type Settings = {
  screenW: number; // szerokość ekranu w cm
  screenH: number; // wysokość ekranu w cm
  camOffsetY: number; // ile cm nad ekranem jest kamerka
  smoothing: number; // 0.05 = bardzo gładko, 1 = bez wygładzania
  distScale: number; // współczynnik z kalibracji
  calibDist: number; // odległość przy kalibracji (cm)
  calibrated: boolean;
  stereo: boolean; // tryb 3D (okulary czerwono-niebieskie)
  swapColors: boolean; // zamiana oczu, gdy czerwone szkło jest na prawym oku
  ipd: number; // rozstaw oczu (cm)
  sceneId: string;
  showRoom: boolean;
  showCamera: boolean;
  stereoStrength: number;
  leakRed: number;
  leakCyan: number;
  ghostTest: boolean;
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
  sceneId: "test",
  showRoom: true,
  showCamera: true,
  stereoStrength: 0.5,
  leakRed: 0,
  leakCyan: 0,
  ghostTest: false,
};

const KEY = "wirtualne-okno-settings";

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_SETTINGS, ...JSON.parse(raw), ghostTest: false };
  } catch {
  }
  return { ...DEFAULT_SETTINGS };
}

export function saveSettings(s: Settings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
  }
}