import {
  BufferAttribute, BufferGeometry, Color, DirectionalLight, Fog, Group, HemisphereLight,
  InstancedMesh, LineBasicMaterial, LineSegments, Object3D, OrthographicCamera,
  Scene, WebGLRenderer,
} from "three";
import { actor } from "./actors";
import { worldClock, weatherAt } from "./clock";
import { portalField, portalAt } from "./portals";
import { dimensionField } from "./dimensionMobs";
import { SNEAK_SPEED, mobField } from "./mobs";
import { ICE_LOOKAHEAD, ICE_TRAIL, PATH_HALF_WIDTH, LIFT_DURATION, ICE_TRIGGER_LEAD, iceStepAt, liftAt } from "./lift";
import { fillTerrain, noise, pathHeight, pathY, type Tile } from "./terrain";
import { worldTiles } from "./tiles";
import { workerField } from "./workers";
import { biomeAt, caveAt } from "./biomes";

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
  const portals = new Group(); scene.add(portals);
  const portal = portalField(portals,tiles,host);
  const hero = actor(tiles, "steve");
  hero.root.scale.setScalar(1.08);
  const wildlife = new Group();
  scene.add(hero.root, wildlife);
  const updateMobs = mobField(wildlife, tiles);
  const dimensionMobs = new Group(); scene.add(dimensionMobs);
  const updateDimensionMobs = dimensionField(dimensionMobs,tiles,host);
  const workers = new Group();
  scene.add(workers);
  const updateWorker = workerField(workers, tiles);

  const terrain = new Group(), lane = new Group();
  scene.add(terrain, lane);
  const icePath = new InstancedMesh(tiles.block("ice"), tiles.material, (ICE_TRAIL + ICE_LOOKAHEAD + 1) * (2 * PATH_HALF_WIDTH + 1));
  icePath.frustumCulled = false;
  scene.add(icePath);
  const transform = new Object3D(), color = new Color();
  let terrainAnchor = -Infinity;
  let iceStep = -Infinity;
  const laneMeshes: { mesh: InstancedMesh; list: number[] }[] = [];

  function updateLane(position: number, stepX: number, reduced: boolean) {
    // A row begins rising before the ice frontier reaches it. Behind the
    // rendered ice trail, normal terrain is restored out of view.
    transform.rotation.set(0, 0, 0);
    for (const { mesh, list } of laneMeshes) {
      let count = 0;
      for (let i = 0; i < list.length; i += 7) {
        const x = list[i];
        const age = (position - (x - ICE_LOOKAHEAD - ICE_TRIGGER_LEAD)) / SPEED;
        const inTrail = x >= stepX - ICE_TRAIL;
        if (inTrail && (x <= iceStepAt(0)+ICE_LOOKAHEAD || age >= LIFT_DURATION || (reduced && x <= stepX + ICE_LOOKAHEAD))) continue;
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
    host.dataset.iceBlocks = String(idx);
    host.dataset.iceWidth = String(2 * PATH_HALF_WIDTH + 1);
    let continuous = true;
    const width = 2 * PATH_HALF_WIDTH + 1;
    for (let x=stepX-1;x<=stepX+ICE_LOOKAHEAD;x++) for(let z=-PATH_HALF_WIDTH;z<=PATH_HALF_WIDTH;z++) {
      icePath.getMatrixAt((x-stepX+ICE_TRAIL)*width+z+PATH_HALF_WIDTH,transform.matrix);
      const e=transform.matrix.elements;
      continuous = continuous && Math.abs(e[12]-x)<.001 && Math.abs(e[14]-z)<.001 && Math.abs(e[13]+.495)<.001 && e[0]>=1 && e[10]>=1;
    }
    host.dataset.iceContinuous = String(continuous);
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
      const caveRoof = caveAt(x) > 0 && y - sy / 2 >= 3.5 && tile === "stone";
      const obstructsLane = overlapsLane && y + sy / 2 >= -.001 && !caveRoof;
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
  const boltGeometry = new BufferGeometry();
  const boltPoints = new Float32Array(7*6);
  boltGeometry.setAttribute('position',new BufferAttribute(boltPoints,3));
  const boltMaterial = new LineBasicMaterial({color:0xe2e6ff,transparent:true,opacity:0,depthWrite:false});
  const bolt = new LineSegments(boltGeometry,boltMaterial);bolt.frustumCulled=false;bolt.visible=false;scene.add(bolt);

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
    const stepX = iceStepAt(focus);
    if (stepX !== iceStep) { iceStep = stepX; updateIcePath(stepX); }
    const anchor = Math.floor(focus / 16) * 16;
    if (anchor !== terrainAnchor) { terrainAnchor = anchor; loadTerrain(anchor); }
    updateLane(focus, stepX, reduced);
    portal.update(focus,t,reduced);
    updateMobs(t, running, reduced);
    updateDimensionMobs(focus,t,reduced);
    host.dataset.workerPhase = updateWorker(t,reduced);

    const sy = pathY(focus);
    hero.root.position.set(focus, sy, 0);
    host.dataset.heroHeight = String(hero.root.position.y);
    // Ice and lifting blocks share the exact same frontier; no delayed replacement.
    host.dataset.iceFrontier = String(stepX+ICE_LOOKAHEAD);
    host.dataset.liftIceSync = String(stepX+ICE_LOOKAHEAD===Math.floor(focus+ICE_TRIGGER_LEAD+ICE_LOOKAHEAD));
    host.dataset.iceReady = String(iceStep === stepX && icePath.count === (ICE_TRAIL + ICE_LOOKAHEAD + 1) * (2 * PATH_HALF_WIDTH + 1));
    hero.pose(t * 5.0, running && !reduced);
    const cave = caveAt(focus), biome = biomeAt(focus);
    host.dataset.biome = biome;
    host.dataset.cave = cave > .5 ? "inside" : "outside";
    const targetX = focus + (aspect < 1.15 ? 2.1 : 3.8);
    camera.position.set(targetX - 15.5, 22.0 - cave * 9 + sy * .55, 22.0);
    const gate=portalAt(focus);
    const endPulse=gate?.destination==="end"?Math.max(0,1-Math.abs(focus-gate.x)/1.6):0;
    // Visual absorption only: keep the real player's ground height unchanged.
    hero.root.scale.setScalar(1.08*(1-(reduced?0:endPulse*.88)));
    const zoom=1+(reduced?0:endPulse*.13);
    if(camera.zoom!==zoom){camera.zoom=zoom;camera.updateProjectionMatrix();}
    camera.lookAt(targetX, 1.05 + sy * .7 - (reduced?0:endPulse*.45), -.15);
    host.dataset.endAbsorb=String(endPulse>.3);

    const world = worldClock(elapsed);
    const elevation = Math.sin(world.angle);
    const daytime = smooth((elevation + .15) / .53);
    const golden = (1 - smooth(Math.abs(elevation) / .46)) * .89;
    const conditions=weatherAt(elapsed,biome,cave);
    const weather=conditions.intensity;
    host.dataset.weather=conditions.kind;
    host.dataset.weatherIntensity=String(weather.toFixed(2));
    sky.copy(nightSky).lerp(daySky, daytime).lerp(sunsetSky, golden * .72).lerp(stormSky, weather * .57);
    sky.lerp(color.set(0x34383b),cave*.84);
    if (biome === "nether") sky.set(0x451c25);
    if (biome === "end") sky.set(0x161321);
    if (biome === "ocean") sky.lerp(color.set(0x73a7c7),daytime*.45);
    fog.color.copy(sky);
    fog.near = 46 - 16 * weather;
    fog.far = 82 - 22 * weather;
    ambient.color.copy(sky).lerp(color.set(0xcbd9f8), .31);
    ambient.groundColor.copy(soilNight).lerp(soilDay, daytime);
    ambient.intensity = (.72 + daytime * 1.31) * (1 - weather * .28) * (1-cave*.42);
    sunlight.color.copy(moonColor).lerp(sunWhite, daytime).lerp(sunWarm, golden * .79);
    sunlight.intensity = (.36 + daytime * 2.18) * (1 - weather * .68) * (1-cave*.78);
    if(biome==="nether"){ambient.color.set(0xff9670);ambient.groundColor.set(0xb34f25);ambient.intensity=1.55;sunlight.color.set(0xffb064);sunlight.intensity=1.15;fog.near=25;fog.far=68;}
    if(biome==="end"){ambient.color.set(0xd5c9ff);ambient.groundColor.set(0x77648d);ambient.intensity=1.6;sunlight.color.set(0xded0ff);sunlight.intensity=1.1;fog.near=45;fog.far=96;}
    if(conditions.kind==="thunder"){sky.lerp(color.set(0x363b4b),weather*.24);fog.color.copy(sky);ambient.intensity+=conditions.lightning*.25;sunlight.intensity+=conditions.lightning*.35;}
    sunlight.position.set(focus - 10 * Math.cos(world.angle), 10 + Math.max(0, elevation) * 10, 12);
    sunlight.target.position.set(focus, 0, 0);

    bolt.visible=conditions.kind==='thunder'&&conditions.lightning>.05&&!reduced;
    if(bolt.visible){
      const event=Math.floor((elapsed%337000)/8200);
      let bx=focus+10+noise(event,3,901)*6, by=18, bz=-8-noise(event,8,901)*6;
      for(let i=0;i<7;i++){
        const nx=bx+(noise(event,i,902)-.5)*2.6,ny=by-2.5,nz=bz+(noise(event,i,903)-.5)*1.1;
        boltPoints.set([bx,by,bz,nx,ny,nz],i*6);bx=nx;by=ny;bz=nz;
      }
      boltGeometry.attributes.position.needsUpdate=true;boltMaterial.opacity=conditions.lightning*.66;
    }
    rain.visible = weather > .01 && !reduced;
    if (rain.visible) {
      const snow=conditions.kind==='snow';
      rainMaterial.color.set(snow?0xf3f7ff:0xa6c1d2);
      rainMaterial.opacity = (snow?.78:conditions.kind==='thunder'?.65:.42) * weather;
      for (let i = 0; i < drops.length; i += 6) {
        const x = focus + (noise(i, 8, 47) - .5) * 38;
        const y = 14 - ((noise(i, 7, 37) * 19 + t * (snow?2.5:conditions.kind==='thunder'?19:13)) % 19);
        const z = (noise(i, 31, 53) - .5) * 33;
        const drift=snow?Math.sin(t*.85+i)*.55:0;
        drops.set([x-y*.07+drift,y,z,x-y*.07+drift+(snow?.10:.065),y-(snow?.10:.68),z+(snow?.09:.05)],i);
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
    portal.dispose(); boltGeometry.dispose(); boltMaterial.dispose(); tiles.dispose(); rainGeometry.dispose(); rainMaterial.dispose();
    renderer.dispose();
    renderer.domElement.remove();
  };
}
