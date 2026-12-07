export const DAY_MS = 1_200_000;
const START_MS = 100_000;

export function worldClock(elapsed: number) {
  const time = elapsed + START_MS;
  const minutes = (360 + Math.floor((time % DAY_MS) / DAY_MS * 1440)) % 1440;
  const hour = Math.floor(minutes / 60);
  const phase = hour < 5 || hour >= 19 ? "밤" : hour < 7 ? "새벽" : hour < 11 ? "아침" : hour < 18 ? "낮" : "노을";
  const weatherTime = elapsed % 337_000;
  const rain = Math.max(0, Math.min(1, (weatherTime - 146_000) / 4500, (198_000 - weatherTime) / 4500));
  return { minutes, hour, phase, rain, angle: (time % DAY_MS) / DAY_MS * Math.PI * 2 };
}
