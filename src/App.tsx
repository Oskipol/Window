import { useEffect, useMemo, useRef, useState } from "react";
import WindowView from "./components/WindowView";
import StartScreen from "./components/StartScreen";
import Calibration from "./components/Calibration";
import SettingsPanel from "./components/SettingsPanel";
import StatusBadge from "./components/StatusBadge";
import HeadDebug from "./components/HeadDebug";
import GhostTest from "./components/GhostTest";
import WeatherBadge from "./components/WeatherBadge";
import { useWeather } from "./hooks/useWeather";
import type { Weather } from "./lib/weather";
import { useHeadTracking } from "./hooks/useHeadTracking";
import { loadSettings, saveSettings, type Settings } from "./settings";

type Step = "start" | "calib" | "window";

export default function App() {
  const [step, setStep] = useState<Step>("start");
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [panelOpen, setPanelOpen] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const { head, videoRef } = useHeadTracking(cameraOn, settings.quality)

  // pętla rysowania czyta ustawienia z refa, żeby nie przebudowywać sceny przy każdej zmianie
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
    const t = setTimeout(() => saveSettings(settings), 300);
    return () => clearTimeout(t);
  }, [settings]);

  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  // pogoda na żywo, którą można nadpisać ręcznie w ustawieniach
  const liveWeather = useWeather();
  const shownWeather = useMemo<Weather>(() => {
    const base: Weather = liveWeather ?? { kind: "clear", intensity: 0, isDay: true, wind: 0, temp: null };
    const w = { ...base };
    if (settings.weatherMode !== "live") {
      w.kind = settings.weatherMode;
      w.intensity = 0.8;
      w.wind = 15;
    }
    if (settings.timeMode !== "live") w.isDay = settings.timeMode === "day";
    return w;
  }, [liveWeather, settings.weatherMode, settings.timeMode]);
  const weatherRef = useRef(shownWeather);
  useEffect(() => {
    weatherRef.current = shownWeather;
  }, [shownWeather]);
  const manualWeather = settings.weatherMode !== "live" || settings.timeMode !== "live";

  return (
    <>
      <WindowView
        head={head}
        settingsRef={settingsRef}
        weatherRef={weatherRef}
        sceneId={settings.sceneId}
        quality={settings.quality}
        screenW={settings.screenW}
        screenH={settings.screenH}
        showRoom={settings.showRoom}
        photoZoom={settings.photoZoom}
        photoTilt={settings.photoTilt}
      />

      {step === "start" && (
        <StartScreen
          calibrated={settings.calibrated}
          onStart={() => {
            setCameraOn(true);
            setStep("calib");
          }}
          onSkipCalibration={() => {
            setCameraOn(true);
            setStep("window");
          }}
        />
      )}

      {step === "calib" && (
        <Calibration
          head={head}
          settings={settings}
          onDone={(patch) => {
            update(patch);
            setStep("window");
          }}
          onCancel={() => setStep(settings.calibrated ? "window" : "start")}
        />
      )}

      {step === "window" && (
        <>
          <StatusBadge head={head} distScale={settings.distScale} />
          <WeatherBadge live={liveWeather} shown={shownWeather} manual={manualWeather} />
          {settings.showCamera && <HeadDebug head={head} videoRef={videoRef} />}
          {settings.ghostTest ? (
            <GhostTest
              settings={settings}
              onChange={update}
              onClose={() => update({ ghostTest: false })}
            />
          ) : panelOpen ? (
            <SettingsPanel
              settings={settings}
              onChange={update}
              onRecalibrate={() => {
                setPanelOpen(false);
                setStep("calib");
              }}
              onGhostTest={() => {
                setPanelOpen(false);
                update({ ghostTest: true, stereo: true });
              }}
              onClose={() => setPanelOpen(false)}
            />
          ) : (
            <button className="btn gear" onClick={() => setPanelOpen(true)}>
              ⚙ Ustawienia
            </button>
          )}
        </>
      )}
    </>
  );
}