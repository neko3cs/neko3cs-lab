import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { noiseGlsl } from "./atmosphere.ts";
import { surfaceGlsl, type Surfaces } from "./surfaces.ts";
import { shadeByTerrain, TEMPLE, type Terrain } from "./terrain.ts";

const WOOD = 0x33261b;
const VERMILION = 0x6b3322;
const PLASTER = 0xa39a84;
const TILE = 0x3a3e40;
const STONE = 0x625f55;
const GOLD = 0x80663a;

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
      const shade = i % 2 === 0 ? 1.15 : 0.7;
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

/** 雨だれ、苔、色あせで古びた材質。 */
function weathered(surfaces: Surfaces, terrain: Terrain): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rockMap = { value: surfaces.rock };
    shadeByTerrain(shader, terrain.sunMap);
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nuniform sampler2D rockMap;\n${noiseGlsl}\n${surfaceGlsl}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 face = normalize(cross(dFdx(vFogWorld), dFdy(vFogWorld)));
        vec4 worn = rockDetail(rockMap, vFogWorld, face, 6.0);
        float upward = abs(face.y);
        vec2 along = vec2(dot(vFogWorld.xz, vec2(0.7, 0.7)), dot(vFogWorld.xz, vec2(-0.7, 0.7)));
        // 壁には縦の雨だれ、屋根には大きな色むら
        float drip = valueNoise(vec2(along.x * 2.2 + along.y * 2.2, vFogWorld.y * 0.22));
        float stain = valueNoise(vFogWorld.xz * 0.23 + 4.0) * 0.6 + valueNoise(vFogWorld.xz * 0.9) * 0.4;
        diffuseColor.rgb *= 0.35 + 0.85 * worn.w + 0.4 * mix(drip, stain, upward);
        float luma = dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(luma) * vec3(1.06, 1.0, 0.9), 0.3 * stain);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.040, 0.046, 0.018), smoothstep(0.58, 0.8, stain) * smoothstep(0.4, 0.8, upward) * 0.7);`)
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
        normal = normalize(normal + (viewMatrix * vec4(worn.xyz, 0.0)).xyz * 0.35);`);
  };
  return material;
}

/** 本堂・三重塔・門を配した寺。正面 (+z) を谷に向ける。 */
export function createTemple(surfaces: Surfaces, terrain: Terrain): THREE.Mesh {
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
  const temple = new THREE.Mesh(geometry, weathered(surfaces, terrain));
  temple.position.set(TEMPLE.x, TEMPLE.height, TEMPLE.z);
  temple.rotation.y = TEMPLE.facing;
  temple.castShadow = temple.receiveShadow = true;
  return temple;
}
