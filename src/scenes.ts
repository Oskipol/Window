export type SceneDef = {
  id: string;
  name: string;
  url?: string; // plik skanu (.spz / .ply); brak = sama siatka
  position: [number, number, number]; // cm, ekran to z = 0, scena jest za nim (z < 0)
  scale: number;
  flip: boolean; // obrót o 180° wokół osi X (wiele skanów jest do góry nogami)
};

export const SCENES: SceneDef[] = [
  {
    id: "test",
    name: "Test (motyl)",
    url: "https://sparkjs.dev/assets/splats/butterfly.spz",
    position: [0, 0, -20],
    scale: 12,
    flip: true,
  },
  { id: "grid", name: "Sama siatka", position: [0, 0, 0], scale: 1, flip: false },
];