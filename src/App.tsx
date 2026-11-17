import { useState } from "react";
import WindowView from "./components/WindowView";
import HeadDebug from "./components/HeadDebug";
import { useHeadTracking } from "./hooks/useHeadTracking";

export default function App() {
  const [cameraOn, setCameraOn] = useState(false);
  const { head, videoRef } = useHeadTracking(cameraOn);

  return (
    <>
      <WindowView head={head} />
      {cameraOn ? (
        <HeadDebug head={head} videoRef={videoRef} />
      ) : (
        <button
          onClick={() => setCameraOn(true)}
          style={{ position: "fixed", right: 16, bottom: 16, padding: "10px 16px" }}
        >
          Włącz kamerę
        </button>
      )}
    </>
  );
}