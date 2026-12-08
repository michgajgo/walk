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

export type WeatherKind = "clear"|"rain"|"thunder"|"snow";
export function weatherAt(elapsed:number,biome:string,cave:number) {
  const p=((elapsed%337000)+337000)%337000;
  if(["desert","badlands","nether","end"].includes(biome))return {kind:"clear" as WeatherKind,intensity:0,lightning:0};
  const windows=[[35000,68000],[83000,117000],[146000,198000],[208000,258000],[285000,319000]];
  const i=windows.findIndex(([a,b])=>p>=a&&p<b);
  if(i<0)return {kind:"clear" as WeatherKind,intensity:0,lightning:0};
  const [a,b]=windows[i];
  const strength=Math.min(1,(p-a)/3500,(b-p)/3500)*(1-cave);
  const snowy=biome==="snow"||biome==="taiga";
  const kind:WeatherKind=snowy?"snow":i===1||i===4?"thunder":"rain";
  const lightning=kind==="thunder"?Math.max(0,1-Math.abs((p-a)%8200-4100)/380)*strength:0;
  return {kind:strength>.01?kind:"clear" as WeatherKind,intensity:strength,lightning};
}
