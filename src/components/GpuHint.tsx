import { isWeakGpu } from "../lib/gpu";

// Strona nie widzi, czy w laptopie jest druga, mocniejsza karta,
// więc przy słabej karcie zawsze podpowiadamy, jak ją włączyć
export default function GpuHint() {
  if (!isWeakGpu()) return null;
  return (
    <p className="muted small" style={{ color: "#e0a050" }}>
      Przeglądarka używa karty zintegrowanej, więc obraz może klatkować.
      Jeśli laptop ma kartę NVIDIA albo AMD: Ustawienia → System → Ekran → Ustawienia grafiki
      → dodaj przeglądarkę → Wysoka wydajność, potem całkiem zamknij i otwórz przeglądarkę.
    </p>
  );
}