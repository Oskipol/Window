import { useState } from "react";
import type { Head } from "../hooks/useHeadTracking";
import { useHeadSnapshot } from "../hooks/useHeadSnapshot";
import type { Settings } from "../settings";

type Props = {
  head: { current: Head };
  settings: Settings;
  onDone: (patch: Partial<Settings>) => void;
  onCancel: () => void;
};

// szerokość i wysokość ekranu z przekątnej w calach i proporcji ekranu
function sizeFromDiagonal(inches: number) {
  const aspect = window.screen.width / window.screen.height;
  const diag = inches * 2.54;
  const h = diag / Math.sqrt(1 + aspect * aspect);
  return { w: +(h * aspect).toFixed(1), h: +h.toFixed(1) };
}

// Przeglądarka nie podaje fizycznego rozmiaru ekranu, ale zna rozdzielczość.
// Typowe rozdzielczości mają typowe przekątne, więc zgadujemy (karta poprawia, jeśli nie trafimy).
const COMMON: Record<string, number> = {
  "3440x1440": 34, "2560x1080": 29, "3840x1600": 38, "5120x2160": 34, "5120x1440": 49,
  "3840x1080": 49, "2560x1440": 27, "3840x2160": 27, "1920x1080": 24, "1920x1200": 24,
  "1680x1050": 22, "1366x768": 15.6, "2560x1600": 16, "2880x1800": 15.4, "3024x1964": 14.2,
  "3456x2234": 16.2, "2560x1664": 13.6, "2880x1864": 15.3, "1440x900": 14, "1280x800": 13.3,
};
function guessDiagonal() {
  // prawdziwe piksele (przy skalowaniu systemu 150% strona widzi mniej pikseli niż ma ekran)
  const r = window.devicePixelRatio || 1;
  const pw = Math.round(window.screen.width * r);
  const ph = Math.round(window.screen.height * r);
  const key = `${Math.max(pw, ph)}x${Math.min(pw, ph)}`;
  return { key, inches: COMMON[key] as number | undefined };
}

// karta płatnicza (i legitymacja, dowód, prawo jazdy) ma zawsze 85,6 × 53,98 mm
const CARD_W = 85.6;
const CARD_H = 53.98;

export default function Calibration({ head, settings, onDone, onCancel }: Props) {
  const guess = guessDiagonal();
  const [step, setStep] = useState<1 | 2>(1);
  // jak ustalamy rozmiar: zgadnięty, kartą albo ręcznie
  const [mode, setMode] = useState<"guess" | "card" | "manual">(guess.inches ? "guess" : "card");
  const [screenW, setScreenW] = useState(settings.screenW);
  const [screenH, setScreenH] = useState(settings.screenH);
  const [diagonal, setDiagonal] = useState(guess.inches ?? 15.6);
  const [pxPerMm, setPxPerMm] = useState(96 / 25.4); // ile pikseli strony to 1 mm
  const [calibDist, setCalibDist] = useState(settings.calibDist);
  const snap = useHeadSnapshot(head);

  const applyDiagonal = () => {
    const { w, h } = sizeFromDiagonal(diagonal);
    setScreenW(w);
    setScreenH(h);
  };

  const acceptGuess = () => {
    const { w, h } = sizeFromDiagonal(guess.inches!);
    setScreenW(w);
    setScreenH(h);
    setStep(2);
  };

  // z karty: znamy piksele na mm, a ekran ma znaną liczbę pikseli
  const acceptCard = () => {
    setScreenW(+(window.screen.width / pxPerMm / 10).toFixed(1));
    setScreenH(+(window.screen.height / pxPerMm / 10).toFixed(1));
    setStep(2);
  };

  const finish = () => {
    if (!snap.detected) return;
    onDone({
      screenW,
      screenH,
      calibDist,
      distScale: calibDist / head.current.z,
      calibrated: true,
    });
  };

  return (
    <div className="overlay">
      <div className="card" style={step === 1 && mode === "card" ? { width: "min(760px, 100%)" } : undefined}>
        <p className="muted small">Kalibracja, krok {step} z 2</p>

        {step === 1 && mode === "guess" && (
          <>
            <h2>Rozmiar ekranu</h2>
            <p>
              Wygląda na to, że masz monitor <b>{guess.inches}"</b> ({guess.key}), czyli około{" "}
              <b>
                {sizeFromDiagonal(guess.inches!).w} × {sizeFromDiagonal(guess.inches!).h} cm
              </b>
              . Zgadza się?
            </p>
            <p className="muted small">
              Przeglądarka nie podaje prawdziwego rozmiaru ekranu, więc zgadujemy po rozdzielczości.
            </p>
            <div className="row">
              <button className="btn primary" onClick={acceptGuess}>
                Tak, zgadza się
              </button>
              <button className="btn" onClick={() => setMode("card")}>
                Nie, zmierzę kartą
              </button>
              <button className="btn" onClick={() => setMode("manual")}>
                Wpiszę ręcznie
              </button>
            </div>
            <div className="row">
              <button className="btn" onClick={onCancel}>
                Wróć
              </button>
            </div>
          </>
        )}

        {step === 1 && mode === "card" && (
          <>
            <h2>Rozmiar ekranu: karta</h2>
            <p>
              Przyłóż do ekranu dowolną kartę płatniczą (albo legitymację, dowód, prawo jazdy: wszystkie
              mają ten sam rozmiar) i suwakiem dopasuj prostokąt tak, żeby był dokładnie wielkości karty.
            </p>
            <div className="card-box" style={{ width: CARD_W * pxPerMm, height: CARD_H * pxPerMm, borderRadius: 3.18 * pxPerMm }} />
            <div className="fields">
              <button className="btn" onClick={() => setPxPerMm((v) => v - 0.01)}>
                −
              </button>
              <input
                type="range"
                min={1.5}
                max={8}
                step={0.005}
                value={pxPerMm}
                onChange={(e) => setPxPerMm(+e.target.value)}
                style={{ flex: 1 }}
              />
              <button className="btn" onClick={() => setPxPerMm((v) => v + 0.01)}>
                +
              </button>
            </div>
            <p className="muted small">
              Wychodzi ekran {(window.screen.width / pxPerMm / 10).toFixed(1)} ×{" "}
              {(window.screen.height / pxPerMm / 10).toFixed(1)} cm
            </p>
            <div className="row">
              <button className="btn" onClick={() => (guess.inches ? setMode("guess") : onCancel())}>
                Wróć
              </button>
              <button className="btn" onClick={() => setMode("manual")}>
                Wpiszę ręcznie
              </button>
              <button className="btn primary" onClick={acceptCard}>
                Dalej
              </button>
            </div>
          </>
        )}

        {step === 1 && mode === "manual" && (
          <>
            <h2>Rozmiar ekranu</h2>
            <p>
              Program musi znać prawdziwy rozmiar ekranu, żeby wiedzieć, gdzie są krawędzie okna.
              Najdokładniej zmierzyć linijką samą świecącą część ekranu.
            </p>
            <div className="fields">
              <label>
                Szerokość [cm]
                <input type="number" step="0.1" value={screenW} onChange={(e) => setScreenW(+e.target.value)} />
              </label>
              <label>
                Wysokość [cm]
                <input type="number" step="0.1" value={screenH} onChange={(e) => setScreenH(+e.target.value)} />
              </label>
            </div>
            <p className="muted small">Nie masz linijki? Wpisz przekątną ekranu w calach:</p>
            <div className="fields">
              <label>
                Przekątna [cale]
                <input type="number" step="0.1" value={diagonal} onChange={(e) => setDiagonal(+e.target.value)} />
              </label>
              <button className="btn" onClick={applyDiagonal}>
                Wylicz
              </button>
            </div>
            <div className="row">
              <button className="btn" onClick={() => setMode(guess.inches ? "guess" : "card")}>
                Wróć
              </button>
              <button className="btn primary" onClick={() => setStep(2)} disabled={screenW <= 0 || screenH <= 0}>
                Dalej
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h2>Odległość</h2>
            <p>
              Usiądź na wprost ekranu w odległości <b>{calibDist} cm</b> (mniej więcej długość ręki),
              patrz w ekran i kliknij „Gotowe”.
            </p>
            <div className="fields">
              <label>
                Odległość kalibracji [cm]
                <input type="number" value={calibDist} onChange={(e) => setCalibDist(+e.target.value)} />
              </label>
            </div>
            <p className={snap.detected ? "status ok" : "status bad"}>
              {snap.detected
                ? `Twarz wykryta, zmierzona odległość: ${snap.z.toFixed(0)} cm (przed kalibracją)`
                : "Nie widzę twarzy, sprawdź oświetlenie i czy kamerka jest włączona"}
            </p>
            <div className="row">
              <button className="btn" onClick={() => setStep(1)}>
                Wróć
              </button>
              <button className="btn primary" onClick={finish} disabled={!snap.detected}>
                Gotowe
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}