export type WeatherKind = "clear" | "clouds" | "fog" | "drizzle" | "rain" | "snow" | "storm";

export type Weather = {
  kind: WeatherKind;
  intensity: number; //jak mocno pada
  isDay: boolean;
  wind: number; // km/h
  temp: number | null; // °C
};

export const KIND_LABELS: Record<WeatherKind, string> = {
  clear: "bezchmurnie",
  clouds: "pochmurno",
  fog: "mgła",
  drizzle: "mżawka",
  rain: "deszcz",
  snow: "śnieg",
  storm: "burza",
};

const CITY = { name: "Wrocław", lat: 51.11, lon: 17.03 };
export const CITY_NAME = CITY.name;

export function fromWmoCode(code: number): { kind: WeatherKind; intensity: number } {
  if (code <= 1) return { kind: "clear", intensity: 0 };
  if (code <= 3) return { kind: "clouds", intensity: 0 };
  if (code === 45 || code === 48) return { kind: "fog", intensity: 1 };
  if (code >= 51 && code <= 57) return { kind: "drizzle", intensity: code <= 51 ? 0.4 : code <= 53 ? 0.7 : 1 };
  if (code >= 61 && code <= 67) return { kind: "rain", intensity: code <= 61 ? 0.4 : code <= 63 ? 0.7 : 1 };
  if (code >= 71 && code <= 77) return { kind: "snow", intensity: code <= 71 ? 0.4 : code <= 73 ? 0.7 : 1 };
  if (code >= 80 && code <= 82) return { kind: "rain", intensity: code === 80 ? 0.5 : code === 81 ? 0.8 : 1 };
  if (code === 85 || code === 86) return { kind: "snow", intensity: code === 85 ? 0.6 : 1 };
  if (code >= 95) return { kind: "storm", intensity: 1 };
  return { kind: "clouds", intensity: 0 };
}

export async function fetchWeather(): Promise<Weather> {
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${CITY.lat}&longitude=${CITY.lon}` +
    `&current=temperature_2m,weather_code,is_day,wind_speed_10m&timezone=Europe%2FWarsaw`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Open-Meteo: ${res.status}`);
  const c = (await res.json()).current;
  return {
    ...fromWmoCode(c.weather_code),
    isDay: c.is_day === 1,
    wind: c.wind_speed_10m,
    temp: c.temperature_2m,
  };
}