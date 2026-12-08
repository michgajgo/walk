import { BoxGeometry, CanvasTexture, MeshLambertMaterial, NearestFilter, NearestMipmapLinearFilter, SRGBColorSpace } from "three";
import { noise, type Tile } from "./terrain";

const colors: Record<Tile, [number, number, number, number]> = {
  grass: [102, 139, 63, 26], grassSide: [117, 86, 59, 32], dirt: [117, 86, 59, 33],
  stone: [124, 125, 119, 25], gravel: [143, 141, 130, 44], ice: [139, 181, 213, 12],
  water: [56, 119, 176, 13], sand: [193, 181, 132, 21], bark: [89, 70, 42, 30],
  rings: [149, 116, 71, 15], leaves: [67, 113, 42, 58], pine: [48, 86, 58, 43],
  grassBlade: [91, 131, 48, 35], yellow: [248, 201, 61, 22], red: [206, 65, 44, 18], snow: [222, 229, 230, 12],
  skin: [173, 124, 83, 18], face: [179, 130, 88, 18], hair: [76, 53, 36, 22],
  shirt: [26, 157, 156, 24], pants: [63, 66, 137, 24], shoe: [58, 62, 74, 14],
  zombie: [88, 123, 47, 33], zombieFace: [87, 121, 50, 25],
  white: [225, 222, 207, 17], chickenFace: [235, 231, 212, 15], wool: [222, 217, 195, 21],
  sheepFace: [163, 141, 117, 19], hoof: [91, 77, 64, 14], npcShirt: [186, 81, 44, 24], steel: [126, 179, 166, 25],
  pig: [222, 142, 145, 22], pigFace: [225, 147, 151, 20], horse: [142, 93, 56, 32], horseFace: [147, 99, 65, 28],
  creeper: [95, 154, 59, 62], creeperFace: [99, 155, 64, 60], spider: [57, 46, 43, 39], spiderFace: [63, 51, 47, 34], skeletonFace: [214, 213, 200, 15],
  cactus:[69,125,47,23], redSand:[177,99,49,27], coalOre:[124,125,119,24], ironOre:[124,125,119,24], planks:[165,124,72,18], moss:[75,119,48,32],
  netherrack:[113,44,45,65], lava:[238,105,15,65], basalt:[61,57,66,28], glowstone:[239,171,68,46], crimson:[132,29,65,36], endStone:[218,218,155,27], obsidian:[35,27,54,30], chorus:[108,67,134,27], purpur:[167,115,170,23],
};

export function worldTiles() {
  const atlas = document.createElement("canvas");
  atlas.width = 256; atlas.height = 256;
  const ctx = atlas.getContext("2d")!;
  const lookup = new Map<Tile, [number, number]>();
  const rgb = (r: number, g: number, b: number) => `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})`;
  (Object.keys(colors) as Tile[]).forEach((tile, index) => {
    const [r, g, b, variance] = colors[tile];
    const ax = (index % 8) * 32 + 8, ay = Math.floor(index / 8) * 32 + 8;
    lookup.set(tile, [ax, ay]);
    for (let y = -8; y < 24; y++) for (let x = -8; x < 24; x++) {
      const px = Math.max(0, Math.min(15, x)), py = Math.max(0, Math.min(15, y));
      const f = noise(px + 11, py + 19, index + 8);
      const cluster = noise(Math.floor(px / 2) + 3, Math.floor(py / 2) + 11, index + 28);
      const d = (f * .54 + cluster * .46 - .5) * variance;
      let color = rgb(r + d, g + d, b + d * .82);
      if (tile === "grassSide" && py < 2 + Math.floor(noise(px, 3, 8) * 4)) color = rgb(91 + d, 126 + d, 53 + d);
      if ((tile === "grassSide" || tile === "dirt") && f > .94 && py > 4) color = rgb(145 + d, 123 + d, 96 + d);
      if (tile === "bark") {
        const line = (noise(Math.floor(px / 2) + 2, 9, 48) - .5) * 47;
        color = rgb(r + d + line, g + d + line * .72, b + d + line * .55);
      }
      if (tile === "coalOre" || tile === "ironOre") {
        if (cluster > .72 && f > .25) color = tile === "coalOre" ? "#343438" : "#b58a70";
      }
      if (tile === "planks" && (py % 5 === 0 || (px + Math.floor(py/5)*7)%15===0)) color = "#795633";
      if (tile === "lava") color = cluster>.6 ? rgb(255,164+d,29) : rgb(224+d,67+d*.65,9);
      if (tile === "glowstone" && (px%5===0 || py%5===0)) color="#aa672c";
      if (tile === "basalt" && px%4===0) color="#38323e";
      if (tile === "obsidian" && f>.78) color="#594270";
      if (tile === "endStone" && cluster>.77) color="#b8b986";
      if (tile === "chorus" && px%4===0) color="#55356f";
      if (tile === "cactus" && px % 4 === 0) color = "#42713a";
      if (tile === "ice" && ((px + py * 2) % 17 < 2 && cluster > .52 || f > .96)) color = rgb(177 + d, 209 + d, 233 + d);
      if (tile === "water" && ((py === 3 || py === 11) && cluster > .42 || (py === 7 && px > 5 && px < 12))) color = rgb(76 + d, 146 + d, 193 + d);
      if (tile === "leaves" || tile === "pine") {
        if (f < .085) color = rgb(r * .46, g * .52, b * .52);
        else if (cluster > .76) color = rgb(r + d + 13, g + d + 15, b + d + 1);
      }
      if (tile === "face") {
        if (py < 4 || (py < 8 && (px < 2 || px > 13))) color = rgb(75 + d * 0.6, 51 + d * 0.5, 34 + d * 0.4);
        if (py >= 8 && py <= 9) {
          if (px >= 2 && px <= 3 || px >= 12 && px <= 13) color = "#f2f0ea";
          if (px >= 4 && px <= 5 || px >= 10 && px <= 11) color = "#4358b8";
        }
        if (py >= 10 && py <= 11 && px >= 6 && px <= 9) color = "#9c6a4a";
        if ((py >= 12 && py <= 13 && px >= 4 && px <= 11) || (py >= 14 && (px >= 4 && px <= 5 || px >= 10 && px <= 11))) color = "#5b3622";
        if (py === 12 && px >= 6 && px <= 9) color = "#8b5941";
      }
      if (tile === "zombieFace") {
        if (py >= 8 && py <= 10 && ((px >= 2 && px <= 5) || (px >= 10 && px <= 13))) color = "#1d271c";
        if (py >= 12 && py <= 13 && px >= 5 && px <= 10) color = "#375628";
      }
      if (tile === "chickenFace") {
        if (py >= 6 && py <= 7 && ((px >= 2 && px <= 3) || (px >= 12 && px <= 13))) color = "#1f1d1b";
        if (py >= 8 && py <= 11 && px >= 4 && px <= 11) color = "#e0ad42";
        if (py >= 12 && py <= 15 && px >= 6 && px <= 9) color = "#b93e32";
      }
      if (tile === "sheepFace") {
        if (py >= 6 && py <= 7 && (px === 2 || px === 13)) color = "#f3f1ea";
        if (py >= 6 && py <= 7 && (px === 3 || px === 12)) color = "#24211e";
        if (py >= 11 && py <= 13 && px >= 5 && px <= 10) color = "#d59d93";
      }
      if (tile === "pigFace") {
        if (py >= 6 && py <= 7 && (px === 2 || px === 13)) color = "#f7f2ee";
        if (py >= 6 && py <= 7 && (px === 3 || px === 12)) color = "#241f1e";
      }
      if (tile === "horseFace") {
        if (py < 12 && px >= 6 && px <= 9) color = rgb(232 + d * 0.5, 215 + d * 0.5, 192 + d * 0.5);
        if (py >= 5 && py <= 7 && (px <= 3 || px >= 12)) color = "#211d18";
      }
      if (tile === "creeperFace") {
        const eye = py >= 4 && py <= 7 && ((px >= 2 && px <= 5) || (px >= 10 && px <= 13));
        const nose = py >= 8 && py <= 11 && px >= 6 && px <= 9;
        const mouth = py >= 10 && py <= 13 && ((px >= 4 && px <= 5) || (px >= 10 && px <= 11));
        if (eye || nose || mouth) color = "#161d14";
      }
      if (tile === "skeletonFace") {
        if (py >= 6 && py <= 9 && ((px >= 2 && px <= 5) || (px >= 10 && px <= 13))) color = "#30312c";
        if (py >= 10 && py <= 11 && px >= 7 && px <= 8) color = "#41423b";
        if (py === 13 && px >= 4 && px <= 11 && px % 2 === 0) color = "#55564d";
      }
      if (tile === "spiderFace") {
        if (py >= 6 && py <= 8 && ((px >= 3 && px <= 5) || (px >= 10 && px <= 12))) color = "#ee3e36";
        if (py >= 9 && py <= 10 && (px === 2 || px === 6 || px === 9 || px === 13)) color = "#b42020";
      }
      ctx.fillStyle = color;
      ctx.fillRect(ax + x, ay + y, 1, 1);
    }
  });
  const texture = new CanvasTexture(atlas);
  texture.magFilter = NearestFilter;
  texture.minFilter = NearestMipmapLinearFilter;
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 4;
  const material = new MeshLambertMaterial({ map: texture });
  const hurt = new MeshLambertMaterial({ map: texture, color: 0xff3838, emissive: 0x9f201f, emissiveIntensity: .56 });
  const geometries = new Map<string, BoxGeometry>();

  // Box faces: east (the walking direction), west, top, bottom, south, north.
  function box(faces: Tile | [Tile, Tile, Tile, Tile, Tile, Tile]) {
    const key = typeof faces === "string" ? faces : faces.join(",");
    const cached = geometries.get(key);
    if (cached) return cached;
    const geometry = new BoxGeometry();
    const uv = geometry.attributes.uv;
    for (let i = 0; i < 24; i++) {
      const [x, y] = lookup.get(typeof faces === "string" ? faces : faces[Math.floor(i / 4)])!;
      uv.setXY(i, (x + .18 + uv.getX(i) * 15.64) / atlas.width, 1 - (y + .18 + (1 - uv.getY(i)) * 15.64) / atlas.height);
    }
    geometry.clearGroups();
    geometries.set(key, geometry);
    return geometry;
  }

  function block(tile: Tile) {
    if (tile === "grass") return box(["grassSide", "grassSide", "grass", "dirt", "grassSide", "grassSide"]);
    if (tile === "bark") return box(["bark", "bark", "rings", "rings", "bark", "bark"]);
    return box(tile);
  }

  return { material, hurt, box, block, dispose() { material.dispose(); hurt.dispose(); texture.dispose(); for (const geometry of geometries.values()) geometry.dispose(); } };
}

export type WorldTiles = ReturnType<typeof worldTiles>;
