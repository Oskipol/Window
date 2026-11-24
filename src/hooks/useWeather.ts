import { useEffect, useState } from "react";
import { fetchWeather, type Weather } from "../lib/weather";

const REFRESH_MS = 10 * 60 * 1000; // co 10 minut

export function useWeather() {
  const [weather, setWeather] = useState<Weather | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = () =>
      fetchWeather()
        .then((w) => !cancelled && setWeather(w))
        .catch((e) => console.warn("Nie udało się pobrać pogody:", e));
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  return weather;
}