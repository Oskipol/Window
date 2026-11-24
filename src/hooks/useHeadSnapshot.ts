import { useEffect, useState } from "react";
import type { Head } from "./useHeadTracking";

// Kopia pozycji głowy odświeżana kilka razy na sekundę, do wyświetlania w interfejsie.
export function useHeadSnapshot(head: { current: Head }, intervalMs = 150) {
  const [snap, setSnap] = useState<Head>(() => ({ ...head.current }));
  useEffect(() => {
    const id = setInterval(() => setSnap({ ...head.current }), intervalMs);
    return () => clearInterval(id);
  }, [head, intervalMs]);
  return snap;
}