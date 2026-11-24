import { CITY_NAME, KIND_LABELS, type Weather } from "../lib/weather";

type Props = { live: Weather | null; shown: Weather; manual: boolean };

export default function WeatherBadge({ live, shown, manual }: Props) {
  const temp = live?.temp != null ? `${Math.round(live.temp)}°C · ` : "";
  return (
    <div className="weather-badge">
      {manual
        ? `Pogoda ustawiona ręcznie: ${KIND_LABELS[shown.kind]}${shown.isDay ? "" : ", noc"}`
        : live
          ? `${CITY_NAME} · ${temp}${KIND_LABELS[live.kind]}${live.isDay ? "" : " · noc"}`
          : "Pobieram pogodę…"}
    </div>
  );
}