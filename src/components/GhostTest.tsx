import type { Settings } from "../settings";
import { GHOST_LEVELS } from "../lib/anaglyph";

type Props = {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onClose: () => void;
};

// Przyciski leżą dokładnie na polach tablicy testowej rysowanej w anaglyph.ts
export default function GhostTest({ settings: s, onChange, onClose }: Props) {
  const redSide = s.swapColors ? "prawe" : "lewe";
  const cyanSide = s.swapColors ? "lewe" : "prawe";
  const pct = (k: number) => `${Math.round(k * 100)}%`;

  return (
    <>
      <div className="ghost-row" style={{ top: "4%", height: "30%" }}>
        {GHOST_LEVELS.map((k) => (
          <button
            key={k}
            className={`ghost-cell ${s.leakRed === k ? "active" : ""}`}
            onClick={() => onChange({ leakRed: k })}
          >
            <span>{pct(k)}</span>
          </button>
        ))}
      </div>
      <div className="ghost-row" style={{ top: "38%", height: "30%" }}>
        {GHOST_LEVELS.map((k) => (
          <button
            key={k}
            className={`ghost-cell ${s.leakCyan === k ? "active" : ""}`}
            onClick={() => onChange({ leakCyan: k })}
          >
            <span>{pct(k)}</span>
          </button>
        ))}
      </div>

      <div className="ghost-panel">
        <b>Dopasowanie kolorów do okularów</b>
        <p className="small">
          <b>Górny rząd:</b> zamknij <b>{cyanSide}</b> oko i kliknij pole, w którym kwadrat jest najmniej widoczny.
          <br />
          <b>Dolny rząd:</b> zamknij <b>{redSide}</b> oko i kliknij pole, w którym koło jest najmniej widoczne.
        </p>
        <p className="muted small">
          Wybrane: górny {pct(s.leakRed)}, dolny {pct(s.leakCyan)}. Jeśli kształt jest wszędzie jaśniejszy od tła,
          albo wszędzie ciemniejszy, daj znać.
        </p>
        <div className="row">
          <button className="btn" onClick={() => onChange({ leakRed: 0, leakCyan: 0 })}>
            Wyzeruj
          </button>
          <button className="btn primary" onClick={onClose}>
            Gotowe
          </button>
        </div>
      </div>
    </>
  );
}