import type { Head } from "../hooks/useHeadTracking";
import { useHeadSnapshot } from "../hooks/useHeadSnapshot";

type Props = { head: { current: Head }; distScale: number };

export default function StatusBadge({ head, distScale }: Props) {
  const snap = useHeadSnapshot(head, 250);
  return (
    <div className={`badge ${snap.detected ? "ok" : "bad"}`}>
      <span className="dot" />
      {snap.detected ? `twarz wykryta · ${(snap.z * distScale).toFixed(0)} cm` : "brak twarzy"}
    </div>
  );
}