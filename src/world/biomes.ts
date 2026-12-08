// Deterministic world regions, independent of chunk boundaries.
export const BIOMES = ['forest','plains','desert','snow','taiga','badlands','ocean','nether','end'] as const;
export type Biome = typeof BIOMES[number];
export function biomeAt(x:number):Biome {
  const n=Math.floor(Math.max(0,x)/88);
  return BIOMES[n%BIOMES.length];
}
export function biomeBlend(x:number) {
  const region=Math.floor(Math.max(0,x)/88), p=((x%88)+88)%88;
  return {current:biomeAt(x),previous:biomeAt((region-1)*88),next:biomeAt((region+1)*88),edge:Math.min(1,p/8,(88-p)/8)};
}
export function caveAt(x:number) {
  const b=biomeAt(x);
  if(b==='ocean'||b==='nether'||b==='end')return 0;
  const p=((x%176)+176)%176;
  if(x<0||p<43||p>76)return 0;
  return Math.min(1,(p-43)/5,(76-p)/5);
}
