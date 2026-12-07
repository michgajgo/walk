import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, Fog, Group, HemisphereLight,
  InstancedMesh, LineBasicMaterial, LineSegments, Object3D, OrthographicCamera,
  Scene, WebGLRenderer,
} from "three";
import { actor, routeObjects } from "./actors";
import { worldClock } from "./clock";
import { SNEAK_SPEED, mobField } from "./mobs";
import { ICE_LOOKAHEAD, ICE_TRAIL, PATH_HALF_WIDTH, LIFT_DURATION, liftAt } from "./lift";
import { fillTerrain, noise, pathHeight, pathY, type Tile } from "./terrain";
import { worldTiles } from "./tiles";

export type ReadFrame = () => { elapsed: number; running: boolean };

const SPEED = SNEAK_SPEED;
const daySky = new Color(0x97b6c5), sunsetSky = new Color(0xa47969), nightSky = new Color(0x1b263b), stormSky = new Color(0x626f7e);
const sunWhite = new Color(0xffeed7), sunWarm = new Color(0xffae68), moonColor = new Color(0x849dff);
const soilDay = new Color(0xa09272), soilNight = new Color(0x575e7c);
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const smooth = (v: number) => { const p = clamp(v); return p * p * (3 - 2 * p); };

export function mountWorld(host: HTMLDivElement, readFrame: ReadFrame) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { antialias: true, alpha: false, powerPreference: "low-power" });
  if (!context) throw new Error("3D 화면을 열 수 없어요.");
  const renderer = new WebGLRenderer({ canvas, context, antialias: true, alpha: false });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.65));
  renderer.domElement.setAttribute("aria-hidden", "true");
  host.append(renderer.domElement);

  const scene = new Scene();
  const sky = new Color();
  scene.background = sky;
  const fog = new Fog(sky, 46, 105);
  scene.fog = fog;
  const camera = new OrthographicCamera(-14, 14, 11, -11, .1, 150);
  const sunlight = new DirectionalLight();
  const ambient = new HemisphereLight();
  scene.add(sunlight, sunlight.target, ambient);
  const tiles = worldTiles();
  const hero = actor(tiles, "steve");
  hero.root.scale.setScalar(1.08);
  const wildlife = new Group();
  scene.add(hero.root, wildlife);
  const updateMobs = mobField(wildlife, tiles);

  const terrain = new Group(), encounters = new Group(), lane = new Group();
  scene.add(terrain, encounters, lane);
  const icePath = new InstancedMesh(tiles.block("ice"), tiles.material, (ICE_TRAIL + ICE_LOOKAHEAD + 1) * (2 * PATH_HALF_WIDTH + 1));
  icePath.frustumCulled = false;
  scene.add(icePath);
  const transform = new Object3D(), color = new Color();
  let terrainAnchor = -Infinity;
  let segmentAnchor = -Infinity;
  let iceStep = -Infinity;
  let objects: ReturnType<typeof routeObjects> = [];
  const laneMeshes: { mesh: InstancedMesh; list: number[] }[] = [];

  function updateLane(position: number, stepX: number, reduced: boolean) {
    // A row begins rising before the ice frontier reaches it. Behind the
    // rendered ice trail, normal terrain is restored out of view.
    transform.rotation.set(0, 0, 0);
    for (const { mesh, list } of laneMeshes) {
      let count = 0;
      for (let i = 0; i < list.length; i += 7) {
        const x = list[i];
        const age = (position - (x - ICE_LOOKAHEAD - 1.25)) / SPEED;
        const inTrail = x >= stepX - ICE_TRAIL;
        if (inTrail && (x <= ICE_LOOKAHEAD || age >= LIFT_DURATION || (reduced && x <= stepX + ICE_LOOKAHEAD))) continue;
        const lift = inTrail && !reduced ? liftAt(age) : { rise: 0, scale: 1 };
        transform.position.set(x, list[i + 1] + lift.rise, list[i + 2]);
        transform.scale.set(list[i + 3], list[i + 4], list[i + 5]);
        transform.updateMatrix();
        mesh.setMatrixAt(count, transform.matrix);
        mesh.setColorAt(count++, color.setScalar(list[i + 6]));
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }
  }

  function updateIcePath(stepX: number) {
    transform.rotation.set(0, 0, 0);
    transform.scale.set(1.004, 1.012, 1.004);
    let idx = 0;
    for (let x = stepX - ICE_TRAIL; x <= stepX + ICE_LOOKAHEAD; x++) for (let z = -PATH_HALF_WIDTH; z <= PATH_HALF_WIDTH; z++) {
      transform.position.set(x, pathHeight(x) - .495, z);
      transform.updateMatrix();
      icePath.setMatrixAt(idx++, transform.matrix);
    }
    icePath.count = idx;
    icePath.instanceMatrix.needsUpdate = true;
  }

  function loadTerrain(anchor: number) {
    for (const cell of terrain.children) (cell as InstancedMesh).dispose();
    terrain.clear();
    for (const { mesh } of laneMeshes) mesh.dispose();
    lane.clear();
    laneMeshes.length = 0;
    const lists = new Map<Tile, number[]>(), laneLists = new Map<Tile, number[]>();
    fillTerrain(anchor, (tile, x, y, z, sx = 1, sy = 1, sz = 1, shade = 1, laneTop = false) => {
      // Every block or decoration overlapping the flat three-wide corridor is cleared, including tall terrain and overhanging branches.
      const overlapsLane = Math.abs(z) < PATH_HALF_WIDTH + .5 + sz / 2 - .001;
      const obstructsLane = overlapsLane && y + sy / 2 >= -.001;
      const target = laneTop || obstructsLane ? laneLists : lists;
      if (!target.has(tile)) target.set(tile, []);
      target.get(tile)!.push(x, y, z, sx, sy, sz, shade);
    });
    for (const [tile, list] of laneLists) {
      const mesh = new InstancedMesh(tiles.block(tile), tiles.material, list.length / 7);
      mesh.frustumCulled = false;
      lane.add(mesh);
      laneMeshes.push({ mesh, list });
    }
    transform.rotation.set(0, 0, 0);
    for (const [tile, list] of lists) {
      const blocks = new InstancedMesh(tiles.block(tile), tiles.material, list.length / 7);
      for (let i = 0; i < list.length; i += 7) {
        transform.position.set(list[i], list[i + 1], list[i + 2]);
        transform.scale.set(list[i + 3], list[i + 4], list[i + 5]);
        transform.updateMatrix();
        blocks.setMatrixAt(i / 7, transform.matrix);
        blocks.setColorAt(i / 7, color.setScalar(list[i + 6]));
      }
      terrain.add(blocks);
    }
  }

  const drops = new Float32Array(180 * 6);
  const rainGeometry = new BufferGeometry();
  rainGeometry.setAttribute("position", new BufferAttribute(drops, 3));
  const rainMaterial = new LineBasicMaterial({ color: 0xa6c1d2, opacity: 0, transparent: true, depthWrite: false });
  const rain = new LineSegments(rainGeometry, rainMaterial);
  rain.frustumCulled = false;
  rain.visible = false;
  scene.add(rain);

  let aspect = 1, frameId = 0, lastElapsed = -1, wasRunning = false, dirty = true, disposed = false;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const resize = new ResizeObserver(([entry]) => {
    const { width, height } = entry.contentRect;
    if (!width || !height) return;
    aspect = width / height;
    const halfHeight = aspect < 1.15 ? 10.2 : 11.2;
    camera.left = -halfHeight * aspect;
    camera.right = -camera.left;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    dirty = true;
  });
  resize.observe(host);

  function update(elapsed: number, running: boolean) {
    const t = elapsed / 1000;
    const reduced = reducedMotion.matches;
    const position = t * SPEED;
    const focus = reduced ? Math.floor(position) : position;
    const stepX = Math.round(focus);
    if (stepX !== iceStep) { iceStep = stepX; updateIcePath(stepX); }
    const anchor = Math.floor(focus / 16) * 16;
    if (anchor !== terrainAnchor) { terrainAnchor = anchor; loadTerrain(anchor); }
    updateLane(focus, stepX, reduced);
    const segment = Math.floor(position / 56);
    if (segment !== segmentAnchor) {
      segmentAnchor = segment;
      encounters.clear();
      objects = [segment - 1, segment, segment + 1].filter((id) => id >= 0).flatMap((id) => routeObjects(tiles, id, pathHeight));
      encounters.add(...objects.map(({ root }) => root));
    }

    updateMobs(t, running, reduced);
    for (const { root, entity, x, trigger } of objects) {
      const age = (position - trigger) / SPEED;
      const lift = liftAt(age);
      root.visible = Math.abs(x - position) < 48 && lift.visible && (!reduced || age < 0);
      if (root.visible) {
        entity.root.position.set(0, lift.rise, 0);
        entity.root.scale.setScalar(lift.scale);
        entity.pose(t * 6.4 + x, false);
      }
    }

    const sy = pathY(focus);
    hero.root.position.set(focus, sy, 0);
    hero.pose(t * 5.0, running && !reduced);
    const targetX = focus + (aspect < 1.15 ? 2.1 : 3.8);
    camera.position.set(targetX - 15.5, 22.0 + sy * .55, 22.0);
    camera.lookAt(targetX, 1.05 + sy * .7, -.15);

    const world = worldClock(elapsed);
    const elevation = Math.sin(world.angle);
    const daytime = smooth((elevation + .15) / .53);
    const golden = (1 - smooth(Math.abs(elevation) / .46)) * .89;
    const weather = world.rain;
    sky.copy(nightSky).lerp(daySky, daytime).lerp(sunsetSky, golden * .72).lerp(stormSky, weather * .57);
    fog.color.copy(sky);
    fog.near = 46 - 16 * weather;
    fog.far = 82 - 22 * weather;
    ambient.color.copy(sky).lerp(color.set(0xcbd9f8), .31);
    ambient.groundColor.copy(soilNight).lerp(soilDay, daytime);
    ambient.intensity = (.72 + daytime * 1.31) * (1 - weather * .28);
    sunlight.color.copy(moonColor).lerp(sunWhite, daytime).lerp(sunWarm, golden * .79);
    sunlight.intensity = (.36 + daytime * 2.18) * (1 - weather * .68);
    sunlight.position.set(focus - 10 * Math.cos(world.angle), 10 + Math.max(0, elevation) * 10, 12);
    sunlight.target.position.set(focus, 0, 0);

    rain.visible = weather > 0 && !reduced;
    if (rain.visible) {
      rainMaterial.opacity = .42 * weather;
      for (let i = 0; i < drops.length; i += 6) {
        const x = focus + (noise(i, 8, 47) - .5) * 38;
        const y = 14 - ((noise(i, 7, 37) * 19 + t * 13) % 19);
        const z = (noise(i, 31, 53) - .5) * 33;
        drops.set([x - y * .07, y, z, x - y * .07 + .065, y - .68, z + .05], i);
      }
      rainGeometry.attributes.position.needsUpdate = true;
    }
  }

  function render() {
    if (disposed) return;
    const { elapsed, running } = readFrame();
    const animationTime = reducedMotion.matches && running ? Math.floor(elapsed / 750) * 750 : elapsed;
    if (dirty || animationTime !== lastElapsed || running !== wasRunning) {
      dirty = false;
      lastElapsed = animationTime; wasRunning = running;
      update(animationTime, running);
      renderer.render(scene, camera);
    }
    frameId = requestAnimationFrame(render);
  }
  const motionChanged = () => { dirty = true; };
  reducedMotion.addEventListener("change", motionChanged);
  frameId = requestAnimationFrame(render);

  return () => {
    disposed = true;
    cancelAnimationFrame(frameId);
    resize.disconnect();
    reducedMotion.removeEventListener("change", motionChanged);
    for (const cell of terrain.children) (cell as InstancedMesh).dispose();
    icePath.dispose();
    for (const { mesh } of laneMeshes) mesh.dispose();
    tiles.dispose(); rainGeometry.dispose(); rainMaterial.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
