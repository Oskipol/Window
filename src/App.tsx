import { useEffect, useRef, useState } from "react";
import WindowView from "./components/WindowView";
import StartScreen from "./components/StartScreen";
import Calibration from "./components/Calibration";
import SettingsPanel from "./components/SettingsPanel";
import StatusBadge from "./components/StatusBadge";
import HeadDebug from "./components/HeadDebug";
import { useHeadTracking } from "./hooks/useHeadTracking";
import GhostTest from "./components/GhostTest";
import { loadSettings, saveSettings, type Settings } from "./settings";

type Step = "start" | "calib" | "window";

export default function App() {
  const [step, setStep] = useState<Step>("start");
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [panelOpen, setPanelOpen] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const { head, videoRef } = useHeadTracking(cameraOn);

  // pętla rysowania czyta ustawienia z refa, żeby nie przebudowywać sceny przy każdej zmianie
  const settingsRef = useRef(settings);
  useEffect(() => {
    settingsRef.current = settings;
    saveSettings(settings);
  }, [settings]);

  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  return (
    <>
      <WindowView
        head={head}
        settingsRef={settingsRef}
        sceneId={settings.sceneId}
        screenW={settings.screenW}
        screenH={settings.screenH}
        showRoom={settings.showRoom}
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