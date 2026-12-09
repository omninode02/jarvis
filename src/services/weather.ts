export type Weather = {
  temp: number;
  humidity: number;
  wind: number;
  summary: string;
};

const CODES: Record<number, string> = {
  0: "Clear Sky",
  1: "Mainly Clear",
  2: "Partly Cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime Fog",
  51: "Light Drizzle",
  53: "Drizzle",
  55: "Dense Drizzle",
  61: "Light Rain",
  63: "Rain",
  65: "Heavy Rain",
  80: "Rain Showers",
  81: "Rain Showers",
  82: "Violent Showers",
  95: "Thunderstorm",
  96: "Thunderstorm & Hail",
};

/** Default local weather coordinates when geolocation isn't granted. */
export const STATION = { name: "Local Station", lat: 17.385, lon: 78.4867 };

function getBrowserCoords(): Promise<{ lat: number; lon: number }> {
  if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
    return Promise.resolve({ lat: STATION.lat, lon: STATION.lon });
  }
  return new Promise((resolve) => {
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude }),
      () => resolve({ lat: STATION.lat, lon: STATION.lon }),
      { timeout: 3000, maximumAge: 600_000 },
    );
  });
}

export async function fetchWeather(): Promise<Weather> {
  const { lat, lon } = await getBrowserCoords();
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,weather_code`;
  const res = await fetch(url);
  if (!res.ok) throw new Error("Weather unavailable");
  const data = (await res.json()) as {
    current: {
      temperature_2m: number;
      relative_humidity_2m: number;
      wind_speed_10m: number;
      weather_code: number;
    };
  };
  const c = data.current;
  const humid = c.relative_humidity_2m > 70 ? " & Humid" : "";
  return {
    temp: Math.round(c.temperature_2m),
    humidity: Math.round(c.relative_humidity_2m),
    wind: Math.round(c.wind_speed_10m * 10) / 10,
    summary: (CODES[c.weather_code] ?? "Clear") + humid,
  };
}
