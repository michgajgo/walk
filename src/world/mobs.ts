import type { Group } from 'three';
import { actor, type Kind } from './actors';
import { worldClock } from './clock';
import { biomeAt } from './biomes';
import { noise, pathY, terrainHeight } from './terrain';
import type { WorldTiles } from './tiles';
import { APPROACH_DISTANCE, LIFT_DURATION, PATH_HALF_WIDTH, liftAt } from './lift';

export const SNEAK_SPEED = 1.295;
type MobKind = Exclude<Kind, 'steve' | 'traveler'>;
type Point = { x: number; y: number; z: number };
type Path = { id: string; kind: MobKind; ends?: number; starts?: number; sample: (t: number) => Point; hit: number; hostile?: boolean };
const radius: Record<MobKind, number> = { chicken: .58, sheep: .78, pig: .78, horse: .92, zombie: .76, creeper: .72, spider: .98, skeleton: .76 };


function floor(x: number, z: number) { return Math.max(-1.03, terrainHeight(Math.round(x), Math.round(z))); }

function smoothStepY(getXZ: (t: number) => { x: number; z: number }, t: number) {
  const { x, z } = getXZ(t);
  const h = floor(x, z);
  const dt = .06;
  for (let k = -5; k <= 5; k++) {
    const tk = Math.round(t / dt) * dt + k * dt;
    const p0 = getXZ(tk - dt), p1 = getXZ(tk);
    const h0 = floor(p0.x, p0.z), h1 = floor(p1.x, p1.z);
    if (h0 === h1) continue;
    if (h1 > h0) {
      const u = (t - (tk - .22)) / .34;
      if (u >= 0 && u <= 1) return h0 + (h1 - h0) * (1 - (1 - u) * (1 - u)) + Math.sin(u * Math.PI) * .40;
    } else {
      const u = (t - (tk - .04)) / .22;
      if (u >= 0 && u <= 1) return h0 + (h1 - h0) * (u * u);
    }
  }
  return h;
}

function collision(path: Path, start: number, end: number) {
  for (let t = Math.max(0, start); t <= end; t += .045) {
    const p = path.sample(t);
    const sy = pathY(t * SNEAK_SPEED);
    const dx = p.x - t * SNEAK_SPEED;
    // Lift creatures that enter the three-block corridor ahead of the walker.
    if (p.y >= sy - 1.05 && dx >= -radius[path.kind] && dx <= APPROACH_DISTANCE && Math.abs(p.z) <= PATH_HALF_WIDTH + .5 + radius[path.kind] * .35) return t;
  }
  return Infinity;
}

export function pasture(segment: number): Path[] {
  const marks: [number, number, MobKind, boolean?][] = [
    [-6, 3.4, 'sheep'], [-.5, -2.4, 'pig'], [2.75, 2.1, 'chicken', true], [4.9, 2.75, 'horse'],
    [9.2, -2.0, 'pig', true], [13.3, -5.1, 'sheep'], [18.3, -3.1, 'chicken'], [23.4, 2.1, 'sheep', true],
    [29.1, -2.4, 'horse', true], [32.9, 5.6, 'pig'], [39.7, -3.25, 'chicken'], [44.5, 2.2, 'pig', true], [49.6, -4, 'horse'],
  ];
  return marks.flatMap(([x, z, kind, crosses], i) => {
    const origin = segment * 56 + x, phase = noise(segment, i, 816) * Math.PI * 2, center = origin / SNEAK_SPEED;
    if (['ocean','nether','end'].includes(biomeAt(origin))) return [];
    const xz = (t: number) => ({
      x: origin + .88 * Math.sin((t - center) * .72 + (crosses ? 0 : phase)),
      z: crosses ? z * Math.sin((t - center) * .64) : z + .85 * Math.sin(t * .36 + phase),
    });
    const sample = (t: number): Point => {
      const { x: sx, z: sz } = xz(t);
      return { x: sx, z: sz, y: smoothStepY(xz, t) };
    };
    const path: Path = { id: `animal:${segment}:${i}`, kind, sample, hit: Infinity };
    path.hit = collision(path, center - 3, center + 3);
    return [path];
  });
}

export const NIGHT_WAVE = 10;

export function nightWave(wave: number): Path[] {
  const start = wave * NIGHT_WAVE;
  if (start < 0 || ['ocean','nether','end'].includes(biomeAt(start*SNEAK_SPEED)) || (biomeAt(start*SNEAK_SPEED)!=='nether' && worldClock(start * 1000).phase !== '밤')) return [];
  return (['zombie', 'creeper', 'spider', 'skeleton'] as const).map((kind, i) => {
    const begins = start + i * .83;
    const front = (wave + i) % 4 !== 0;
    let x = begins * SNEAK_SPEED + (front ? 9.2 + i : -5.4);
    let z = ((wave + i) % 2 ? -1 : 1) * (4.25 + i * 1.15);
    const speed = [2.05, 2.22, 2.73, 2.14][i], dt = .05, points: { x: number; z: number }[] = [];
    for (let j = 0; j <= 240; j++) {
      points.push({ x, z });
      const dx = (begins + j * dt) * SNEAK_SPEED - x, length = Math.hypot(dx, z) || 1;
      x += dx / length * speed * dt; z -= z / length * speed * dt;
    }
    const xz = (t: number) => {
      const f = Math.max(0, Math.min(points.length - 1, (t - begins) / dt));
      const a = points[Math.floor(f)], b = points[Math.ceil(f)], p = f % 1;
      return { x: a.x + (b.x - a.x) * p, z: a.z + (b.z - a.z) * p };
    };
    const sample = (t: number): Point => {
      const { x: sx, z: sz } = xz(t);
      return { x: sx, z: sz, y: smoothStepY(xz, t) };
    };
    const path: Path = { id: `monster:${wave}:${kind}`, kind, sample, starts: begins, ends: begins + 12, hit: Infinity, hostile: true };
    path.hit = collision(path, begins, begins + 12);
    return path;
  });
}

export function mobField(group: Group, tiles: WorldTiles) {
  const models = new Map<string, ReturnType<typeof actor>>();
  let pastureId = NaN, waveId = NaN, animals: Path[] = [], monsters: Path[] = [];
  return function updateMobs(t: number, running: boolean, reduced: boolean) {
    const x = t * SNEAK_SPEED, segment = Math.floor(x / 56), wave = Math.floor(t / NIGHT_WAVE);
    if (pastureId !== segment) { pastureId = segment; animals = [segment - 1, segment, segment + 1].flatMap(pasture); }
    if (waveId !== wave) { waveId = wave; monsters = [wave - 1, wave].flatMap(nightWave); }
    const present = new Set<string>();
    for (const path of [...animals, ...monsters]) {
      const age = t - path.hit;
      if (age >= LIFT_DURATION || t < (path.starts ?? 0) || (age < 0 && t > (path.ends ?? Infinity))) continue;
      const p = path.sample(Math.min(t, path.hit));
      if (Math.abs(p.x - x) > 35) continue;
      if (['ocean','nether','end'].includes(biomeAt(p.x))) continue;
      if (reduced && age >= 0) continue;
      present.add(path.id);
      let model = models.get(path.id);
      if (!model) { model = actor(tiles, path.kind); model.root.name = path.id; models.set(path.id, model); group.add(model.root); }
      const future = path.sample(Math.min(t, path.hit) + .055);
      model.root.rotation.y = -Math.atan2(future.z - p.z, future.x - p.x);
      const lift = liftAt(age);
      model.root.position.set(p.x, p.y + lift.rise, p.z);
      model.root.scale.setScalar(lift.scale);
      model.pose(t * (path.hostile ? 10.4 : 6.1) + p.x, running && !reduced && age < 0);
    }
    for (const [id, model] of models) if (!present.has(id)) { model.root.removeFromParent(); models.delete(id); }
  };
}
