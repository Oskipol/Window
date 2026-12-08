import type { RoomDef } from "./lib/roomModel";

export type SceneDef = {
  id: string;
  name: string;
  url?: string; // plik skanu (.spz / .ply); brak = sama siatka
  liteUrl?: string;
  // Zwykły skan: położenie i skala ustawiane ręcznie
  position?: [number, number, number]; // cm, ekran to z = 0, scena jest za nim (z < 0)
  scale?: number;
  flip?: boolean; // obrót o 180° wokół osi X (wiele skanów jest do góry nogami)
  // Splat zrobiony z jednego zdjęcia (np. SHARP): położenie liczy się samo z rozmiaru ekranu
  photo?: {
    tanX: number; // połowa kąta widzenia zdjęcia w poziomie (tangens) = (szerokość / 2) / ogniskowa
    tanY: number; // to samo w pionie
    near: number; // odległość najbliższego punktu zdjęcia (w jednostkach pliku)
    // otwór okna na zdjęciu (w tangensach kątów, y w dół); tylko tam pada deszcz i śnieg
    opening?: { x0: number; x1: number; y0: number; y1: number };
    outside?: number; // od jakiej głębokości zaczyna się "na zewnątrz" (w jednostkach pliku)
    sky?: number; // od jakiej głębokości to już niebo (w jednostkach pliku)
  };
  // ściana z oknem jako prawdziwy model 3D (patrz roomModel.ts); pokój ze splata jest wtedy ukryty
  room?: RoomDef;
};

export const SCENES: SceneDef[] = [
  {
    id: "city",
    name: "Opuszczone miasto",
    url: `${import.meta.env.BASE_URL}scenes/city.spz`,
        liteUrl: `${import.meta.env.BASE_URL}scenes/city-lite.spz`,
    // z pliku SHARP: obraz 1672×941, ogniskowa 1330 px, parapet ok. 2,15 jednostki od aparatu
    photo: {
      tanX: 836 / 1330.3,
      tanY: 470.5 / 1330.3,
      near: 2.15,
      // otwór okna na obrazku: od 200 do 1555 px w poziomie i od 50 do 745 px w pionie
      opening: {
        x0: (200 - 836) / 1330.3,
        x1: (1555 - 836) / 1330.3,
        y0: (50 - 470.5) / 1330.3,
        y1: (745 - 470.5) / 1330.3,
      },
      outside: 3.5,
      sky: 170,
    },
    // ściana, rama i parapet jako proste bryły; punkty zmierzone na obrazku (px) i w głębi splata
    room: {
      color: `${import.meta.env.BASE_URL}scenes/city-color.jpg`,
      width: 1672,
      height: 941,
      f: 1330.3,
      cx: 836,
      cy: 470.5,
      inner: [[194, 51], [1525, 57], [1540, 754], [187, 755]],
      outer: [[122, -25], [1597, -20], [1602, 812], [118, 812]],
      wallZ: 2.28,
      innerZ: 2.7,
      hideBelow: 2.6,
            groundY: 2.4,
                  groundFar: 10,
      backZ: 230,
      outside: 3.5,
      sky: 170,
    },
  },
  {
    id: "test",
    name: "Test (motyl)",
    url: "https://sparkjs.dev/assets/splats/butterfly.spz",
    position: [0, 0, -8],
    scale: 12,
    flip: true,
  },
    {
    id: "okno",
    name: "Moje okno",
    url: `${import.meta.env.BASE_URL}scenes/okno.ply`,
    position: [0, 0, 60], // aparat = oko widza, 60 cm przed ekranem
    scale: 1,
    flip: true,
  },
  { id: "grid", name: "Sama siatka" },
];
