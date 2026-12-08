import { PATH_HALF_WIDTH } from "./lift";
import { biomeAt, caveAt } from "./biomes";

export type Tile = "grass" | "grassSide" | "dirt" | "stone" | "gravel" | "ice" | "water" | "sand" | "bark" | "rings" | "leaves" | "pine" | "grassBlade" | "yellow" | "red" | "snow" | "skin" | "face" | "hair" | "shirt" | "pants" | "shoe" | "zombie" | "zombieFace" | "white" | "chickenFace" | "wool" | "sheepFace" | "hoof" | "npcShirt" | "steel" | "pig" | "pigFace" | "horse" | "horseFace" | "creeper" | "creeperFace" | "spider" | "spiderFace" | "skeletonFace" | "cactus" | "redSand" | "coalOre" | "ironOre" | "planks" | "moss" | "netherrack" | "lava" | "basalt" | "glowstone" | "crimson" | "endStone" | "obsidian" | "chorus" | "purpur";

export function noise(a: number, b: number, seed = 0) {
  let n = Math.imul(a | 0, 0x1b873593) ^ Math.imul(b | 0, 0x85ebca6b) ^ Math.imul(seed | 0, 0x9e3779b1);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
function field(x: number, z: number, size: number, seed: number) {
  const gx = Math.floor(x / size), gz = Math.floor(z / size);
  let tx = x / size - gx, tz = z / size - gz;
  tx *= tx * (3 - 2 * tx); tz *= tz * (3 - 2 * tz);
  return mix(mix(noise(gx, gz, seed), noise(gx + 1, gz, seed), tx), mix(noise(gx, gz + 1, seed), noise(gx + 1, gz + 1, seed), tx), tz);
}

function naturalPathHeight(x: number) {
  if (x <= 2) return 0;
  return Math.max(0, Math.round(Math.sin(x * 0.17) * 1.45 + Math.cos(x * 0.06) * 1.1 - 0.35));
}

// The ice corridor is always at one fixed elevation.
export function pathHeight(_x: number) { return 0; }
export function pathY(_x: number) { return 0; }

export function terrainHeight(x: number, z: number) {
  const region = biomeAt(x);
  if(region==="ocean") {
    const reef=field(x,z,13,312);
    return -7+Math.round(reef*3);
  }
  if(region==="nether") {
    const ridge=field(x,z,13,501)*.7+field(x,z,5,502)*.3;
    return ridge<.42 ? -5 : Math.round((ridge-.42)*21)-1;
  }
  if(region==="end") {
    const island=field(x,z,16,709)*.75+field(x,z,7,710)*.25;
    return island<.46 ? -28 : Math.round((island-.46)*12)-2;
  }
  const path = naturalPathHeight(x);
  if (Math.abs(z) <= PATH_HALF_WIDTH) return path;
  const cut = Math.max(0, 1 - Math.hypot((x + 5) / 7, (z - 8) / 5));
  const spur = Math.max(0, 1 - Math.hypot((x - 8) / 8, (z + 6) / 5.5));
  const hill = field(x, z, 11, 61) * 5.2 + field(x, z, 5, 13) * 1.7 - 3.0;
  const edge = Math.min(1, Math.abs(z) / 4);
  const raw = Math.floor((hill + spur * 5.2 - cut * 6.3) * edge + .78 + (z < 0 ? .46 : -.1));
  const b = biomeAt(x);
  const variation = b === "plains" || b === "desert" ? .55 : b === "badlands" ? 1.4 : 1;
  const height = Math.round(path + (raw - path) * edge * variation);
  return z > 0 && z <= 3 ? Math.min(height, path + z - 1) : height;
}

// Choose a real, reasonably level worksite off the ice lane for each one-minute encounter.
export function workerSite(minute: number) {
  const origin = Math.round(minute * 60 * 1.295) + 5;
  let best = { x: origin, z: -4, score: Infinity };
  for (const dx of [0,1,-1,2,-2]) for (const z of [-4,-5,-3,-6,4,5,3,6]) {
    const x = origin + dx, h = terrainHeight(x,z);
    if (h < -1) continue;
    let score = Math.abs(dx)*.3 + Math.abs(Math.abs(z)-4)*.4 + (z>0?1.4:0) + Math.abs(h)*.4;
    for(let i=-3;i<=3;i++) score += Math.abs(terrainHeight(x+i,z)-h)*3;
    if(score < best.score) best = {x,z,score};
  }
  return {x:best.x,z:best.z,y:terrainHeight(best.x,best.z)};
}

export function surface(x: number, z: number, height: number): Tile {
  const biome = biomeAt(x);
  if (biome === "ocean") return "sand";
  if (biome === "nether") return "netherrack";
  if (biome === "end") return "endStone";
  if (height < -1) return "sand";
  if (height === -1) return "sand";
  if (biome === "desert") return "sand";
  if (biome === "snow") return "snow";
  if (biome === "badlands") return height >= 2 ? "stone" : "redSand";
  const initialRock = Math.hypot((x - 8) / 7, (z + 3) / 4.2);
  const ridges = field(x, z, 6, 76);
  if ((height >= 2 && initialRock < .83) || (height >= 3 && ridges > .54)) return ridges < .46 ? "gravel" : "stone";
  return "grass";
}

type Place = (tile: Tile, x: number, y: number, z: number, sx?: number, sy?: number, sz?: number, tone?: number, laneTop?: boolean) => void;
const trees = [[-10, -4, 1], [-3, -6, 0], [3, -9, 0], [12, -9, 1], [18, -6, 0], [15, 8, 0], [1, 11, 1], [-12, 10, 0], [18, 13, 1], [-17, -2, 0]];

function tree(place: Place, x: number, y: number, z: number, spruce: boolean) {
  const h = spruce ? 5 + Math.floor(noise(x, z, 53) * 2) : 3 + Math.floor(noise(x, z, 53) * 2);
  for (let i = 0; i < h; i++) place("bark", x, y + i + .5, z, .78, 1, .78, .91);
  const tile = spruce ? "pine" : "leaves";
  for (let level = spruce ? 2 : h - 1; level <= h + 1; level++) {
    const radius = spruce ? (level === h + 1 ? 0 : level < h - 1 && level % 2 === 0 ? 2 : 1) : level <= h ? 2 : 1;
    for (let dx = -radius; dx <= radius; dx++) for (let dz = -radius; dz <= radius; dz++) {
      if (!dx && !dz && level < h) continue;
      if (radius && Math.abs(dx) === radius && Math.abs(dz) === radius && (level !== h || noise(x + dx, z + dz, level) < .75)) continue;
      place(tile, x + dx, y + level + .5, z + dz, 1, 1, 1, .78 + noise(x + dx, z + dz, level + 5) * .23);
    }
  }
}

export function fillTerrain(anchor: number, place: Place) {
  const firstMinute = Math.max(1, Math.floor((anchor-55)/(60*1.295)));
  const lastMinute = Math.ceil((anchor+60)/(60*1.295));
  const sites = Array.from({length: Math.max(0,lastMinute-firstMinute+1)},(_,i)=>workerSite(firstMinute+i));
  for (let x = anchor - 48; x <= anchor + 52; x++) for (let z = -38; z <= 38; z++) {
    const cave = caveAt(x), biome = biomeAt(x);
    const h = terrainHeight(x, z), top = surface(x, z, h);
    // Dimensions are generated independently from the always-present ice bridge.
    if(biome==="ocean" || biome==="nether" || biome==="end") {
      if(biome==="end" && h<=-28) continue;
      const material:Tile=biome==="ocean"?"sand":biome==="nether"?"netherrack":"endStone";
      const base=biome==="end"?Math.min(-5,h-3):Math.min(h-2,-3);
      const tint=.85+noise(x,z,212)*.2;
      // Render exposed cliffs and solid island sides without filling the void.
      for(let level=base;level<h;level++) {
        const tile:Tile=biome==="nether" && level<h-2 && noise(x,z,level+419)>.72?"basalt":material;
        place(tile,x,level+.5,z,1,1,1,tint);
      }
      if(biome==="ocean") {
        place("water",x,-.72,z,1,.12,1,.82+noise(x,z,813)*.12);
        continue;
      }
      if(biome==="nether") {
        if(h<-2)place("lava",x,-2.15,z,1,.18,1,1);
        if(h>=0 && Math.abs(z)>3 && noise(x,z,141)>.989) {
          const tall=2+Math.floor(noise(x,z,142)*4);
          for(let i=0;i<tall;i++)place("basalt",x,h+i+.5,z,1,1,1,.9);
          place("glowstone",x,h+tall+.5,z,1,1,1,1.12);
        } else if(h>=0 && Math.abs(z)>2 && noise(x,z,144)>.986) {
          place("crimson",x,h+.5,z,.65,1,.65);
          for(let dx=-1;dx<=1;dx++)for(let dz=-1;dz<=1;dz++)place("crimson",x+dx,h+1.5,z+dz,1,1,1,1);
        }
        continue;
      }
      // End islands, tall obsidian towers and chorus vegetation above the void.
      if(h>=-1 && Math.abs(z)>=4 && x%17===0 && z%11===0) {
        const height=6+Math.floor(noise(x,z,721)*7);
        for(let level=0;level<height;level++)place("obsidian",x,h+level+.5,z,1.8,1,1.8,.9);
        place("purpur",x,h+height+.5,z,.8,1,.8,1.1);
      } else if(h>=-1 && Math.abs(z)>2 && noise(x,z,722)>.986) {
        for(let level=0;level<3;level++)place("chorus",x,h+level+.5,z,.38,1,.38);
        place("purpur",x,h+3.3,z,.65,.65,.65);
        place("chorus",x+.55,h+1.7,z,.9,.34,.34);
      }
      continue;
    }
    const inCorridor = Math.abs(z) <= PATH_HALF_WIDTH;
    const atWall = Math.abs(z) === PATH_HALF_WIDTH + 1;
    // Terrain beside the cut must be solid down to the ice foundation, even if the original neighboring terrain was higher.
    const exposed = Math.min(h - 1, terrainHeight(x - 1, z), terrainHeight(x + 1, z), terrainHeight(x, z - 1), terrainHeight(x, z + 1), inCorridor || atWall ? -3 : h - 1);
    const tint = .86 + field(x, z, 7, 68) * .18 + noise(x, z, 12) * .095;
    for (let level = exposed; level < h; level++) {
      const tile = level + 1 === h ? top : h - level > 3 || top === "stone" || top === "gravel" ? "stone" : "dirt";
      place(tile, x, level + .5, z, 1, 1, 1, tint, level >= -1 && Math.abs(z) <= PATH_HALF_WIDTH);
    }
    if (inCorridor && h < -1) for (let level = h; level < -1; level++) place("stone", x, level + .5, z, 1, 1, 1, tint);
    if (h < -1 && !inCorridor) place(biome === "snow" ? "ice" : "water", x, -1.11, z, 1, .08, 1, tint);
    // Hollow mountain passage: roof and rear rock wall, with the near side cut away for the isometric camera.
    if (cave > 0 && z >= -7 && z <= 3) {
      const roof = 4 + Math.floor((1-cave)*3 + noise(x,z,71)*1.6);
      if (z <= 0) for(let y=roof;y<roof+2;y++) place("stone",x,y+.5,z,1,1,1,.80+noise(x,z,y)*.18);
      if (z <= -4) for(let y=Math.max(0,h);y<roof;y++) {
        const n=noise(x,z,y+191); place(n>.96?"ironOre":n>.87?"coalOre":"stone",x,y+.5,z,1,1,1,.83);
      }
      if (z === -3 && noise(x,z,192)>.88) { place("moss",x,Math.max(0,h)+.2,z,.7,.4,.7); }
      continue;
    }
    if (biome === "desert" || biome === "badlands") {
      if (Math.abs(z)>3 && h>=0 && noise(x,z,133)>.989) for(let i=0;i<2+Math.floor(noise(x,z,134)*2);i++) place("cactus",x,h+i+.5,z,.72,1,.72);
      continue;
    }
    if (biome === "snow" && Math.abs(z)>3 && h>=0 && noise(x,z,4)>.994) { tree(place,x,h,z,true); continue; }
    if (top !== "grass" || Math.abs(z) < 2) continue;

    // Reserve the NPC work area, not the surrounding landscape.
    if (sites.some(site => Math.abs(x-site.x)<=5 && Math.abs(z-site.z)<=3)) continue;
    const fixed = trees.find(([tx, tz]) => x === tx && z === tz);
    if (fixed || ((x < -19 || x > 21 || Math.abs(z) >= 13) && (z < -3 || z >= 8) && noise(x, z, 4) > (biome === "taiga" ? .983 : biome === "plains" ? .998 : .994))) {
      tree(place, x, h, z, fixed ? Boolean(fixed[2]) : biome === "taiga" || noise(x, z, 49) > .65);
    } else {
      const plant = noise(x, z, 42);
      if (plant > .78) {
        const lx = x + (noise(x, z, 92) - .5) * .48, lz = z + (noise(x, z, 64) - .5) * .48;
        const size = .27 + noise(x, z, 62) * .34;
        if (plant > .976) {
          place("grassBlade", lx, h + size * .36, lz, .08, size * .72, .08, .82);
          place(plant > .989 ? "red" : "yellow", lx, h + size * .77, lz, .21, .14, .21);
        } else {
          place("grassBlade", lx - .12, h + size * .39, lz + .06, .08, size * .78, .12, tint);
          place("grassBlade", lx + .03, h + size * .5, lz - .05, .09, size, .12, tint);
          if (plant > .86) place("grassBlade", lx + .17, h + size * .33, lz + .02, .08, size * .66, .13, tint);
        }
      }
    }
  }
}
