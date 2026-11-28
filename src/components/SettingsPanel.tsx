import type { Settings } from "../settings";
import { SCENES } from "../scenes";
import { KIND_LABELS, type WeatherKind } from "../lib/weather";
import { isWeakGpu } from "../lib/gpu";

type Props = {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onRecalibrate: () => void;
  onGhostTest: () => void;
  onClose: () => void;
};

export default function SettingsPanel({ settings: s, onChange, onRecalibrate, onGhostTest, onClose }: Props) {
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen();
  };

  return (
    <div className="panel">
      <div className="panel-head">
        <b>Ustawienia</b>
        <button className="icon" onClick={onClose} aria-label="Zamknij">
          ✕
        </button>
      </div>

      <label>
        Widok
        <select value={s.sceneId} onChange={(e) => onChange({ sceneId: e.target.value })}>
          {SCENES.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name}
            </option>
          ))}
        </select>
      </label>
            <label>
        Jakość
        <select value={s.quality} onChange={(e) => onChange({ quality: e.target.value as Settings["quality"] })}>
          <option value="auto">Automatycznie ({isWeakGpu() ? "niska" : "wysoka"})</option>
          <option value="high">Wysoka</option>
          <option value="low">Niska (płynniej na słabszym sprzęcie)</option>
        </select>
      </label>
                {SCENES.find((d) => d.id === s.sceneId)?.photo && (
        <>
          <label>
            Przybliżenie sceny: {s.photoZoom.toFixed(2)}×
            <input
              type="range"
              min={0.8}
              max={1.6}
              step={0.01}
              value={s.photoZoom}
              onChange={(e) => onChange({ photoZoom: +e.target.value })}
            />
          </label>
          <label>
            Widok w pionie: {s.photoTilt > 0.05 ? "dół" : s.photoTilt < -0.05 ? "góra" : "środek"}
            <input
              type="range"
              min={-1}
              max={1}
              step={0.05}
              value={s.photoTilt}
              onChange={(e) => onChange({ photoTilt: +e.target.value })}
            />
          </label>
        </>
      )}

      <label>
        Czułość ruchu głowy: {Math.round(s.motionScale * 100)}%
        <input
          type="range"
          min={0.1}
          max={1}
          step={0.05}
          value={s.motionScale}
          onChange={(e) => onChange({ motionScale: +e.target.value })}
        />
      </label>
      <label>
        Pogoda
        <select
          value={s.weatherMode}
          onChange={(e) => onChange({ weatherMode: e.target.value as Settings["weatherMode"] })}
        >
          <option value="live">Na żywo (Wrocław)</option>
          {(Object.keys(KIND_LABELS) as WeatherKind[]).map((k) => (
            <option key={k} value={k}>
              {KIND_LABELS[k]}
            </option>
          ))}
        </select>
      </label>

      <label>
        Pora dnia
        <select
          value={s.timeMode}
          onChange={(e) => onChange({ timeMode: e.target.value as Settings["timeMode"] })}
        >
          <option value="live">Na żywo</option>
          <option value="day">Dzień</option>
          <option value="night">Noc</option>
        </select>
      </label>

      <label className="check">
        <input type="checkbox" checked={s.stereo} onChange={(e) => onChange({ stereo: e.target.checked })} />
        Tryb 3D (okulary czerwono-niebieskie)
      </label>
      {s.stereo && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={s.swapColors}
              onChange={(e) => onChange({ swapColors: e.target.checked })}
            />
            Czerwone szkło na prawym oku
          </label>
          <label>
            Siła 3D: {Math.round(s.stereoStrength * 100)}%
            <input
              type="range"
              min={0.1}
              max={1}
              step={0.05}
              value={s.stereoStrength}
              onChange={(e) => onChange({ stereoStrength: +e.target.value })}
            />
          </label>
                    <label>
            Kolory w 3D
            <select
              value={s.anaglyphMode}
              onChange={(e) => onChange({ anaglyphMode: e.target.value as Settings["anaglyphMode"] })}
            >
              <option value="dubois">Dubois (najmniej przebijania)</option>
              <option value="simple">Prosty (z dopasowaniem kolorów)</option>
              <option value="gray">W szarościach (najczyściej)</option>
            </select>
          </label>
          <button className="btn" onClick={onGhostTest}>
            Dopasuj kolory do okularów
          </button>
        </>
      )}

      <label>
        Wygładzanie ruchu: {s.smoothing.toFixed(2)}
        <input
          type="range"
          min={0.05}
          max={1}
          step={0.01}
          value={s.smoothing}
          onChange={(e) => onChange({ smoothing: +e.target.value })}
        />
      </label>

      <label>
        Kamerka nad ekranem: {s.camOffsetY.toFixed(1)} cm
        <input
          type="range"
          min={0}
          max={5}
          step={0.1}
          value={s.camOffsetY}
          onChange={(e) => onChange({ camOffsetY: +e.target.value })}
        />
      </label>

      <label className="check">
        <input type="checkbox" checked={s.showRoom} onChange={(e) => onChange({ showRoom: e.target.checked })} />
        Pokaż siatkę
      </label>
      <label className="check">
        <input
          type="checkbox"
          checked={s.showCamera}
          onChange={(e) => onChange({ showCamera: e.target.checked })}
        />
        Podgląd kamery
      </label>

      <p className="muted small">
        Ekran: {s.screenW} × {s.screenH} cm
      </p>
      <div className="row">
        <button className="btn" onClick={onRecalibrate}>
          Kalibruj ponownie
        </button>
        <button className="btn" onClick={toggleFullscreen}>
          Pełny ekran
        </button>
      </div>
    </div>
  );
}