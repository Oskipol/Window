import { useEffect, useState } from "react";
import type { Head } from "./useHeadTracking";

// Kopia pozycji głowy odświeżana kilka razy na sekundę, do wyświetlania w interfejsie.
// (Sama pozycja zmienia się 30 razy na sekundę, ale przerysowywanie Reacta tak często nie ma sensu.)
export function useHeadSnapshot(head: { current: Head }, intervalMs = 150) {
  const [snap, setSnap] = useState<Head>(() => ({ ...head.current }));
  useEffect(() => {
    const id = setInterval(() => setSnap({ ...head.current }), intervalMs);
    return () => clearInterval(id);
  }, [head, intervalMs]);
  return snap;
}