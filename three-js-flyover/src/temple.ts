import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { TEMPLE } from "./terrain.ts";

const WOOD = 0x3d2a1e;
const VERMILION = 0x9a3b24;
const PLASTER = 0xd8d0bd;
const TILE = 0x454b52;
const STONE = 0x77736a;
const GOLD = 0xc79a45;

function paint(geometry: THREE.BufferGeometry, hex: number): THREE.BufferGeometry {
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  flat.deleteAttribute("uv");
  const color = new THREE.Color(hex);
  const colors = new Float32Array(flat.getAttribute("position").count * 3);
  for (let k = 0; k < colors.length; k += 3) color.toArray(colors, k);
  flat.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  return flat;
}

function box(width: number, height: number, depth: number, x: number, y: number, z: number, hex: number) {
  return paint(new THREE.BoxGeometry(width, height, depth).translate(x, y + height / 2, z), hex);
}

/** 反りのある寄棟屋根。軒の四隅を持ち上げ、瓦の筋を色の濃淡で表す。 */
function roof(width: number, depth: number, rise: number, y: number): THREE.BufferGeometry[] {
  const ridge = Math.max(width - depth, width * 0.08);
  const columns = 40;
  const rows = 8;
  const position: number[] = [];
  const colors: number[] = [];
  const tile = new THREE.Color(TILE);
  const corners = [[-1, 1], [1, 1], [1, -1], [-1, -1]];

  function point(side: number, s: number, t: number): [number, number, number] {
    const [ax, az] = corners[side];
    const [bx, bz] = corners[(side + 1) % 4];
    const halfWidth = THREE.MathUtils.lerp(width, ridge, t) / 2;
    const halfDepth = (depth / 2) * (1 - t);
    const lift = Math.abs(s * 2 - 1) ** 4 * rise * 0.22 * (1 - t) ** 2;
    return [(ax + (bx - ax) * s) * halfWidth, y + rise * t ** 1.55 + lift, (az + (bz - az) * s) * halfDepth];
  }

  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < columns; i++) {
      const shade = i % 2 === 0 ? 1.25 : 0.8;
      for (let j = 0; j < rows; j++) {
        const a = point(side, i / columns, j / rows);
        const b = point(side, (i + 1) / columns, j / rows);
        const c = point(side, i / columns, (j + 1) / rows);
        const d = point(side, (i + 1) / columns, (j + 1) / rows);
        position.push(...a, ...b, ...c, ...c, ...b, ...d);
        for (let n = 0; n < 6; n++) colors.push(tile.r * shade, tile.g * shade, tile.b * shade);
      }
    }
  }

  const surface = new THREE.BufferGeometry();
  surface.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  surface.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  surface.computeVertexNormals();
  return [
    surface,
    box(width * 0.9, 0.5, depth * 0.9, 0, y - 0.5, 0, WOOD),
    box(ridge + 1, 0.8, 0.9, 0, y + rise - 0.2, 0, 0x2c3035),
  ];
}

/** 柱と壁からなる 1 層分。 */
function storey(width: number, depth: number, height: number, y: number, wall: number, post: number) {
  const parts = [box(width, height, depth, 0, y, 0, wall), box(width + 0.4, 0.6, depth + 0.4, 0, y + height - 0.6, 0, post)];
  const bays = Math.round(width / 3.6);
  for (let i = 0; i <= bays; i++) {
    const x = (i / bays - 0.5) * width;
    parts.push(box(0.55, height, 0.55, x, y, depth / 2, post), box(0.55, height, 0.55, x, y, -depth / 2, post));
    if (i < bays) parts.push(box((width / bays) * 0.55, height * 0.6, 0.15, x + width / bays / 2, y, depth / 2 + 0.05, WOOD));
  }
  return parts;
}

function mainHall() {
  return [
    box(38, 2.4, 26, 0, 0, 0, STONE),
    box(8, 1.2, 4, 0, 0, 14.5, STONE),
    ...storey(30, 18, 8, 2.4, PLASTER, WOOD),
    ...roof(42, 30, 5.5, 10.6),
    ...storey(22, 12, 3.5, 13, PLASTER, WOOD),
    ...roof(32, 22, 9, 17),
  ];
}

function pagoda() {
  const parts = [box(16, 1.8, 16, 0, 0, 0, STONE)];
  let y = 1.8;
  for (let tier = 0; tier < 3; tier++) {
    const size = 8.5 - tier * 1.3;
    parts.push(...storey(size, size, 5, y, PLASTER, VERMILION), ...roof(size + 8, size + 8, 3.2, y + 5.2));
    y += 8;
  }
  parts.push(box(0.6, 8, 0.6, 0, y - 0.5, 0, GOLD));
  for (let ring = 0; ring < 5; ring++) {
    parts.push(paint(new THREE.TorusGeometry(1 - ring * 0.1, 0.22, 6, 12).rotateX(Math.PI / 2).translate(0, y + 2 + ring, 0), GOLD));
  }
  return parts;
}

function gate() {
  return [
    box(14, 0.8, 7, 0, 0, 0, STONE),
    ...[-5, -2, 2, 5].map((x) => box(0.8, 6, 0.8, x, 0.8, 0, VERMILION)),
    box(12, 1, 1.2, 0, 6.2, 0, VERMILION),
    ...roof(18, 11, 3.6, 7.6),
  ];
}

/** 本堂・三重塔・門を配した寺。正面 (+z) を谷に向ける。 */
export function createTemple(): THREE.Mesh {
  const place = (parts: THREE.BufferGeometry[], x: number, z: number) =>
    parts.map((part) => part.translate(x, 0, z));
  const lanterns = [-1, 1].flatMap((side) =>
    [8, 20, 32].flatMap((z) => [
      box(0.5, 1.8, 0.5, side * 5, 0, z, STONE),
      box(1.4, 1, 1.4, side * 5, 1.8, z, PLASTER),
      box(1.9, 0.5, 1.9, side * 5, 2.8, z, STONE),
    ]),
  );
  const geometry = mergeGeometries([
    ...place(mainHall(), -8, -12),
    ...place(pagoda(), 30, 6),
    ...place(gate(), -4, 44),
    ...lanterns,
  ]);
  const temple = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  temple.position.set(TEMPLE.x, TEMPLE.height, TEMPLE.z);
  temple.rotation.y = TEMPLE.facing;
  temple.castShadow = temple.receiveShadow = true;
  return temple;
}
