import { useEffect, useState } from "react";
import { unusedDiscreteGpu } from "../lib/gpu";

// Podpowiedź dla laptopów z dwiema kartami, gdy przeglądarka używa słabszej
export default function GpuHint() {
  const [gpu, setGpu] = useState<string | null>(null);
  useEffect(() => {
    unusedDiscreteGpu().then(setGpu);
  }, []);
  if (!gpu) return null;
  return (
    <p className="muted small" style={{ color: "#e0a050" }}>
      Masz kartę {gpu}, ale przeglądarka używa zintegrowanej, więc obraz może klatkować.
      Windows: Ustawienia → System → Ekran → Ustawienia grafiki → dodaj przeglądarkę → Wysoka wydajność,
      potem całkiem zamknij i otwórz przeglądarkę.
    </p>
  );
}