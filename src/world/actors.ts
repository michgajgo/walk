import { Group, Mesh, MeshBasicMaterial, PlaneGeometry } from "three";
import { type Tile } from "./terrain";
import { APPROACH_DISTANCE } from "./lift";
import type { WorldTiles } from "./tiles";

export type Kind = "steve" | "zombie" | "traveler" | "chicken" | "sheep" | "pig" | "horse" | "creeper" | "spider" | "skeleton";
const shadowGeometry = new PlaneGeometry(1, 1);
const shadowMaterial = new MeshBasicMaterial({ color: 0x172018, transparent: true, opacity: .24, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });

export function actor(tiles: WorldTiles, kind: Kind) {
  const root = new Group(), body = new Group();
  root.add(body);
  const shadow = new Mesh(shadowGeometry, shadowMaterial);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = .008;
  shadow.scale.set(kind === "horse" ? 1.8 : kind === "sheep" || kind === "pig" ? 1.3 : .83, kind === "chicken" ? .55 : .76, 1);
  root.add(shadow);
  const parts: Mesh[] = [];
  const box = (parent: Group, faces: Parameters<WorldTiles["box"]>[0], x: number, y: number, z: number, w: number, h: number, d: number) => {
    const part = new Mesh(tiles.box(faces), tiles.material);
    part.scale.set(w, h, d);
    part.position.set(x, y, z);
    parent.add(part);
    parts.push(part);
    return part;
  };
  const pivot = (x: number, y: number, z: number) => {
    const p = new Group(); p.position.set(x, y, z); body.add(p); return p;
  };
  const legs: Group[] = [], arms: Group[] = [];
  let workTool: Group | undefined, carriedBlock: Group | undefined;
  if (kind === "chicken") {
    box(body, "white", -.11, .48, 0, .54, .37, .37);
    box(body, "white", -.11, .50, -.21, .39, .24, .06);
    box(body, "white", -.11, .50, .21, .39, .24, .06);
    box(body, ["chickenFace", "white", "white", "white", "white", "white"], .19, .71, 0, .28, .36, .32);
    box(body, "yellow", .36, .69, 0, .14, .11, .22);
    box(body, "red", .33, .59, 0, .09, .11, .11);
    for (const z of [-.1, .1]) {
      const leg = pivot(0, .31, z); legs.push(leg);
      box(leg, "yellow", 0, -.146, 0, .055, .29, .055);
      box(leg, "yellow", .05, -.285, 0, .16, .05, .085);
    }
  } else if (kind === "sheep") {
    box(body, "wool", -.2, .91, 0, 1.07, .70, .70);
    box(body, "wool", .32, 1.09, 0, .42, .52, .52);
    box(body, ["sheepFace", "wool", "sheepFace", "sheepFace", "sheepFace", "sheepFace"], .48, 1.08, 0, .34, .42, .42);
    for (const x of [-.55, .1]) for (const z of [-.22, .22]) {
      const leg = pivot(x, .66, z); legs.push(leg);
      box(leg, "wool", 0, -.18, 0, .20, .36, .20);
      box(leg, "hoof", 0, -.49, 0, .15, .30, .15);
    }
  } else if (kind === "pig") {
    box(body, "pig", -.14, .7, 0, 1.08, .58, .60);
    box(body, ["pigFace", "pig", "pig", "pig", "pig", "pig"], .48, .84, 0, .48, .48, .50);
    box(body, "pig", .75, .76, 0, .14, .19, .28);
    for (const z of [-.071, .071]) box(body, "hoof", .822, .767, z, .014, .05, .048);
    for (const x of [-.51, .2]) for (const z of [-.205, .205]) { const leg = pivot(x, .47, z); legs.push(leg); box(leg, "pig", 0, -.235, 0, .18, .47, .18); }
  } else if (kind === "horse") {
    box(body, "horse", -.25, 1.34, 0, 1.28, .71, .66);
    const neck = pivot(.31, 1.40, 0); neck.rotation.z = -.40;
    box(neck, "horse", 0, .32, 0, .42, .9, .42);
    box(neck, "hoof", -.22, .41, 0, .1, .66, .44);
    box(body, ["horseFace", "horse", "horse", "horse", "horse", "horse"], .67, 2.06, 0, .52, .48, .39);
    box(body, "hoof", .88, 1.96, 0, .26, .25, .34);
    for (const z of [-.13,.13]) box(body, "horse", .51, 2.36, z, .12, .29, .12);
    const tail = box(body, "hoof", -.91, .97, 0, .19, .98, .22); tail.rotation.z = -.34;
    for (const x of [-.65, .2]) for (const z of [-.23,.23]) {
      const leg = pivot(x, 1.09, z); legs.push(leg); box(leg, "horse", 0, -.48, 0, .19, .96, .165); box(leg, "hoof", .026, -1, 0, .22, .18, .18);
    }
  } else if (kind === "skeleton") {
    box(body, ["skeletonFace","white","white","white","white","white"], 0, 1.96, 0, .55,.55,.55);
    box(body, "white", 0, 1.3, 0, .18,.64,.17);
    box(body, "white", 0, .98, 0, .24,.16,.43);
    for (const y of [1.19,1.34,1.49]) {
      box(body,"white",.035,y,0,.27,.08,.46);
      for (const side of [-1,1]) box(body,"white",-.065,y,side*.20,.10,.09,.10);
    }
    for (const z of [-.15,.15]) {
      const leg = pivot(0,.94,z); legs.push(leg);
      box(leg,"white",0,-.45,0,.13,.90,.13);
      box(leg,"white",.04,-.88,0,.22,.12,.15);
    }
    for (const z of [-.33,.33]) {
      const arm = pivot(0,1.57,z); arms.push(arm);
      box(arm,"white",0,-.34,0,.13,.68,.13);
    }
  } else if (kind === "creeper") {
    box(body, "creeper", 0, .86, 0, .34, 1.08, .52);
    box(body, ["creeperFace", "creeper", "creeper", "creeper", "creeper", "creeper"], 0, 1.66, 0, .56, .56, .56);
    for (const x of [-.22,.22]) for (const z of [-.15,.15]) {
      const leg = pivot(x,.42,z); legs.push(leg); box(leg, "creeper", 0, -.21, 0, .24, .42, .24);
    }
  } else if (kind === "spider") {
    box(body, "spider", -.50, .58, 0, .74, .56, .82);
    box(body, "spider", .02, .46, 0, .42, .38, .44);
    box(body, ["spiderFace", "spider", "spider", "spider", "spider", "spider"], .44, .44, 0, .48, .42, .50);
    for (const side of [-1,1]) for (let i = 0; i < 4; i++) {
      const leg = pivot(.24 - i * .17, .44, side * .22); legs.push(leg);
      const upper = box(leg, "spider", 0, .01, side * .25, .105, .102, .56); upper.rotation.x = -side * .20;
      const lower = box(leg, "spider", 0, -.18, side * .64, .092, .10, .43); lower.rotation.x = side * .97;
    }
  } else {
    const undead = kind === "zombie";
    const skin: Tile = undead ? "zombie" : "skin";
    const shirt: Tile = kind === "traveler" ? "npcShirt" : "shirt";
    const cap: Tile = undead ? "zombie" : kind === "traveler" ? "hoof" : "hair";
    const head = box(body, [undead ? "zombieFace" : "face", cap, cap, skin, skin, skin], 0, 1.95, 0, .6, .6, .6);
    if (!undead) {
      for (const z of [-.301, .301]) box(body, cap, -.04, 2.146, z, .54, .215, .019);
      box(body, cap, -.156, 2.027, .304, .288, .123, .018);
      box(body, cap, -.156, 2.027, -.304, .288, .123, .018);
    }
    head.position.y -= .055;
    box(body, shirt, 0, 1.30, 0, .315, .69, .607);
    box(body, shirt, -.011, .925, -.084, .319, .09, .39);
    for (const z of [-.163, .163]) {
      const leg = pivot(0, .94, z); legs.push(leg);
      box(leg, "pants", 0, -.407, 0, .295, .81, .287);
      box(leg, "shoe", .016, -.855, 0, .33, .17, .29);
    }
    for (const z of [-.435, .435]) {
      const arm = pivot(0, 1.62, z); arms.push(arm);
      box(arm, shirt, 0, -.1, 0, .292, .275, .257);
      box(arm, skin, 0, -.421, 0, .265, .407, .23);
      if (kind === "traveler" && z > 0) {
        workTool = new Group(); arm.add(workTool); workTool.position.set(.08,-.61,0);
        box(workTool,"bark",.15,0,0,.42,.065,.065);
        box(workTool,"steel",.32,.06,0,.15,.27,.10); workTool.visible = false;
        carriedBlock = new Group(); arm.add(carriedBlock); carriedBlock.position.set(.17,-.65,0);
        box(carriedBlock,"rings",0,0,0,.27,.27,.27); carriedBlock.visible = false;
      }
    }
  }

  const crouch = kind === "steve";
  if (crouch) {
    const upper = pivot(0, .94, 0);
    for (const child of [...body.children]) if (child !== upper && !legs.includes(child as Group)) upper.attach(child);
    upper.position.set(-.08, .79, 0);
    upper.rotation.z = -.48;
    for (const leg of legs) { leg.position.x = -.08; leg.position.y = .79; leg.scale.y = .84; }
  }

  let tinted = false;
  function pose(step: number, moving: boolean, knocked = 0, hit = false, work: 'chop' | 'place' | 'carry' | null = null) {
    const stride = moving ? Math.sin(step) * (crouch ? .32 : .55) : 0;
    legs.forEach((leg, index) => {
      if (kind === "spider") leg.rotation.y = (index < 4 ? 1 : -1) * (.82 - (index % 4) * .53) + stride * (index % 2 ? -.55 : .55);
      else leg.rotation.z = stride * (index % (legs.length === 4 ? 3 : 2) === 0 ? 1 : -1);
    });
    arms.forEach((arm, index) => {
      arm.rotation.z = kind === "zombie" ? 1.48 + stride * .18 : stride * (index === 0 ? -1 : 1);
      arm.rotation.x = index === 0 ? -.025 : .025;
    });
    if (workTool) workTool.visible = work === 'chop';
    if (carriedBlock) carriedBlock.visible = work === 'carry' || work === 'place';
    if (kind === 'traveler' && work && arms[1]) {
      arms[1].rotation.z = work === 'chop' ? 1.03 + Math.sin(step * 2.1) * .72 : work === 'place' ? .95 + Math.sin(step * 1.7) * .38 : .88;
    }
    body.position.y = (moving ? Math.abs(Math.sin(step)) * (crouch ? .02 : .055) : 0) + knocked * .29;
    body.rotation.x = -knocked * Math.PI / 2;
    shadow.visible = knocked < .63;
    if (hit !== tinted) { tinted = hit; for (const part of parts) part.material = hit ? tiles.hurt : tiles.material; }
  }
  return { root, pose };
}

const travelerMarks = [9.5, 24.5, 41.5] as const;

export function routeObjects(tiles: WorldTiles, segment: number, heightAt: (x: number) => number) {
  return travelerMarks.map((position) => {
    const x = segment * 56 + position;
    const entity = actor(tiles, "traveler");
    entity.root.rotation.y = Math.PI * .82;
    const root = new Group();
    root.position.set(x, heightAt(Math.round(x)), 0);
    root.add(entity.root);
    return { root, entity, x, trigger: x - APPROACH_DISTANCE };
  });
}
