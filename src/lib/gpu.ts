import type { Settings } from "../settings";

// Czy grafika jest słaba (zintegrowana albo rysowanie na procesorze)?
// Wtedy ładujemy lżejszą wersję splata (mniej plamek), żeby było płynnie.
let cached: boolean | null = null;

export function isWeakGpu() {
  if (cached !== null) return cached;
  let name = "";
  try {
    const gl = document.createElement("canvas").getContext("webgl2");
    const ext = gl?.getExtension("WEBGL_debug_renderer_info");
    name = (ext && gl ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : "") as string;
  } catch {
    name = "";
  }
  // nazwa typu "ANGLE (Intel, Intel(R) UHD Graphics ...)"; Apple M* jest mocne, więc go pomijamy
  cached = /intel|swiftshader|llvmpipe|software|mali|adreno|powervr|radeon\(tm\) graphics|radeon graphics|vega \d/i.test(name);
  // telefony i tablety też traktujemy jak słabe
  if (/android|iphone|ipad/i.test(navigator.userAgent)) cached = true;
  return cached;
}

// czy używać niskiej jakości (ustawienie albo automatycznie przy słabej karcie)
export function isLowQuality(q: Settings["quality"]) {
  return q === "low" || (q === "auto" && isWeakGpu());
}
export async function unusedDiscreteGpu(): Promise<string | null> {
  if (!isWeakGpu() || !("gpu" in navigator)) return null;
  try {
    const adapter = await (navigator as any).gpu.requestAdapter({ powerPreference: "high-performance" });
    const info = adapter?.info ?? {};
    const name = `${info.vendor ?? ""} ${info.description ?? ""}`.toLowerCase();
    if (name.includes("nvidia")) return "NVIDIA";
    if (name.includes("amd") && !name.includes("radeon(tm) graphics")) return "AMD";
  } catch {
    // brak WebGPU albo błąd: nic nie pokazujemy
  }
  return null;
}