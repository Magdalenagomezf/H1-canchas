/** With no time chosen the club is shown at night, with the lights on. */
export const NIGHT_HOUR = 21;
/** The court lights are on from this hour. */
export const LIGHTS_ON_HOUR = 19;

/** "18:30:00" as 18.5. The hours after midnight still belong to the night before. */
export function hourOf(time: string | null | undefined): number {
  if (!time) return NIGHT_HOUR;
  const [hours, minutes] = time.split(':').map(Number);
  if (hours < 6) return 23;
  return hours + (minutes || 0) / 60;
}

/** 0 up to `from`, 1 past `to` and a soft step in between. */
function smooth(from: number, to: number, value: number): number {
  const x = Math.max(0, Math.min(1, (value - from) / (to - from)));
  return x * x * (3 - 2 * x);
}

/** How much daylight and how much sunset there is at an hour, both from 0 to 1. */
export function daylightAt(hour: number): { day: number; dusk: number } {
  return {
    day: 1 - smooth(16.5, 20.6, hour),
    dusk: smooth(16.5, 19.2, hour) * (1 - smooth(19.4, 21, hour)),
  };
}
