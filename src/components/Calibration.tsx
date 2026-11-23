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

export default function Calibration({ head, settings, onDone, onCancel }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [screenW, setScreenW] = useState(settings.screenW);
  const [screenH, setScreenH] = useState(settings.screenH);
  const [diagonal, setDiagonal] = useState(15.6);
  const [calibDist, setCalibDist] = useState(settings.calibDist);
  const snap = useHeadSnapshot(head);

  const applyDiagonal = () => {
    const { w, h } = sizeFromDiagonal(diagonal);
    setScreenW(w);
    setScreenH(h);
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
      <div className="card">
        <p className="muted small">Kalibracja, krok {step} z 2</p>

        {step === 1 && (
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
              <button className="btn" onClick={onCancel}>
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