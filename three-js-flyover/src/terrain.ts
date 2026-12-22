import * as THREE from "three";
import { noiseGlsl, sunDirection, time } from "./atmosphere.ts";
import { clamp01, fbm, ridged, smoothstep } from "./noise.ts";

export const WORLD_SIZE = 6000;
const SEGMENTS = 640;
const STEP = WORLD_SIZE / SEGMENTS;
export const WATER_LEVEL = 6;

/** 中心からの角度に対する、谷 (飛行コース) の半径。 */
export function valleyRadius(angle: number): number {
  return 1500 + 260 * Math.sin(angle * 3) + 140 * Math.cos(angle * 5 + 1);
}

/** 鳥が飛び込む淵の位置 (中心からの角度)。 */
export const DIVE_ANGLE = 0.45;
const POOL_ANGLE = DIVE_ANGLE + 0.07;

const meander = (x: number, z: number) => (fbm(x / 260 + 3, z / 260, 3) - 0.5) * 220;

/** 中心からの角度に対する、川の中心。 */
export function riverPoint(angle: number, out: THREE.Vector3): THREE.Vector3 {
  let radius = valleyRadius(angle);
  for (let i = 0; i < 6; i++) {
    radius = valleyRadius(angle) - meander(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  return out.set(Math.cos(angle) * radius, WATER_LEVEL, Math.sin(angle) * radius);
}

const TEMPLE_ANGLE = 0.84;
const TEMPLE_RADIUS = valleyRadius(TEMPLE_ANGLE) + 165;

/** 寺の敷地。正面を谷の中心線の手前側 (飛んでくる方向) へ向ける。 */
export const TEMPLE = {
  x: Math.cos(TEMPLE_ANGLE) * TEMPLE_RADIUS,
  z: Math.sin(TEMPLE_ANGLE) * TEMPLE_RADIUS,
  height: 58,
  radius: 62,
  facing: -Math.PI * 0.72,
};

function rawHeight(x: number, z: number): number {
  const fromValley = Math.abs(Math.hypot(x, z) - valleyRadius(Math.atan2(z, x)));
  const wall = smoothstep(40, 650, fromValley);
  const mountains = ridged(x / 900 + 11.3, z / 900 + 4.7, 6);
  const detail = fbm(x / 160, z / 160, 4);
  const ground = 8 + detail * 40 + wall * (mountains * 520 - 40);
  // 谷の中を蛇行する川床を掘る。飛び込む場所は広く深い淵にする
  const angle = Math.atan2(z, x);
  const pool = smoothstep(0.17, 0.08, Math.abs(angle - POOL_ANGLE));
  const fromRiver = Math.abs(Math.hypot(x, z) - valleyRadius(angle) + meander(x, z));
  const river = smoothstep(75 + 30 * pool, 18 + 30 * pool, fromRiver);
  const carved = ground + (-4 - 16 * pool - ground) * river;
  // 寺の敷地は平らにならす
  const terrace = smoothstep(TEMPLE.radius + 55, TEMPLE.radius, Math.hypot(x - TEMPLE.x, z - TEMPLE.z));
  return carved + (TEMPLE.height - carved) * terrace;
}

/** 頂点色に、画素単位の色むらと凹凸を重ねる。 */
function groundMaterial(): THREE.Material {
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vGround;\nvarying float vSteep;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position;\nvSteep = 1.0 - normal.y;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec3 vGround;
        varying float vSteep;
        uniform float time;
        ${noiseGlsl}
        float caustic(vec2 p) {
          float a = valueNoise(p * 0.32 + time * vec2(0.45, 0.3));
          float b = valueNoise(p * 0.41 - time * vec2(0.35, 0.5) + 7.0);
          return pow(1.0 - abs(a - b), 9.0);
        }
        float grain(vec2 p) {
          return valueNoise(p / 31.0) * 0.5 + valueNoise(p / 9.0) * 0.32 + valueNoise(p / 2.3) * 0.18;
        }
        // 急斜面には横向きの地層、緩い場所には草むらのむらを出す
        float surface(vec3 p) {
          float strata = valueNoise(vec2(p.y / 6.0 + valueNoise(p.xz / 40.0) * 3.0, (p.x + p.z) / 90.0));
          return mix(grain(p.xz), strata * 0.3 + grain(p.xz + p.y) * 0.7, smoothstep(0.2, 0.45, vSteep));
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        diffuseColor.rgb *= 0.45 + 1.1 * surface(vGround);`)
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
        float bumpBase = surface(vGround);
        vec2 bump = vec2(surface(vGround + vec3(2.0, 0.0, 0.0)) - bumpBase, surface(vGround + vec3(0.0, 0.0, 2.0)) - bumpBase);
        normal = normalize(normal - (viewMatrix * vec4(bump.x, 0.0, bump.y, 0.0)).xyz * 2.2);`)
      .replace("#include <opaque_fragment>", `
        float submerged = smoothstep(0.0, -2.0, vGround.y - ${WATER_LEVEL.toFixed(1)});
        outgoingLight += submerged * vec3(0.10, 0.22, 0.22) * (0.25 + 1.8 * caustic(vGround.xz));
        #include <opaque_fragment>`);
  };
  return material;
}

export interface Terrain {
  mesh: THREE.Mesh;
  heightAt(x: number, z: number): number;
  /** 0 (影) 〜 1 (日なた) */
  sunAt(x: number, z: number): number;
}

export function createTerrain(): Terrain {
  const side = SEGMENTS + 1;
  const heights = new Float32Array(side * side);
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      heights[j * side + i] = rawHeight(i * STEP - WORLD_SIZE / 2, j * STEP - WORLD_SIZE / 2);
    }
  }

  function sample(grid: Float32Array, x: number, z: number): number {
    const gx = Math.min(SEGMENTS - 0.001, Math.max(0, (x + WORLD_SIZE / 2) / STEP));
    const gz = Math.min(SEGMENTS - 0.001, Math.max(0, (z + WORLD_SIZE / 2) / STEP));
    const i = Math.floor(gx);
    const j = Math.floor(gz);
    const k = j * side + i;
    const top = grid[k] + (grid[k + 1] - grid[k]) * (gx - i);
    const bottom = grid[k + side] + (grid[k + side + 1] - grid[k + side]) * (gx - i);
    return top + (bottom - top) * (gz - j);
  }

  const heightAt = (x: number, z: number) => sample(heights, x, z);

  // 太陽に向かってレイを進め、地形に遮られるかを事前に焼き込む (実行時の影描画を省く)
  const sun = new Float32Array(side * side);
  const flat = Math.hypot(sunDirection.x, sunDirection.z);
  for (let j = 0; j < side; j++) {
    for (let i = 0; i < side; i++) {
      const x = i * STEP - WORLD_SIZE / 2;
      const z = j * STEP - WORLD_SIZE / 2;
      const y = heights[j * side + i];
      let lit = 1;
      for (let d = 20; d < 1200 && lit > 0; d *= 1.18) {
        const rayY = y + 4 + (d * sunDirection.y) / flat;
        const ground = heightAt(x + (d * sunDirection.x) / flat, z + (d * sunDirection.z) / flat);
        lit = Math.min(lit, clamp01(1 + (rayY - ground) / (d * 0.08)));
      }
      sun[j * side + i] = lit;
    }
  }

  const geometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEGMENTS, SEGMENTS);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.getAttribute("position");
  for (let k = 0; k < position.count; k++) {
    position.setY(k, heights[k]);
  }
  geometry.computeVertexNormals();

  const normal = geometry.getAttribute("normal");
  const colors = new Float32Array(position.count * 3);
  const forest = new THREE.Color(0x17260f);
  const meadow = new THREE.Color(0x535c2a);
  const rock = new THREE.Color(0x5f5a50);
  const shore = new THREE.Color(0x8a7f62);
  const gravel = new THREE.Color(0x968b72);
  const color = new THREE.Color();
  for (let k = 0; k < position.count; k++) {
    const x = position.getX(k);
    const z = position.getZ(k);
    color
      .copy(forest)
      .lerp(meadow, smoothstep(45, 20, heights[k]) * fbm(x / 60, z / 60, 3))
      .lerp(shore, smoothstep(WATER_LEVEL + 7, WATER_LEVEL + 1, heights[k]))
      .lerp(rock, smoothstep(0.66, 0.48, normal.getY(k) + (fbm(x / 25, z / 25, 3) - 0.5) * 0.2))
      .lerp(gravel, smoothstep(TEMPLE.radius + 2, TEMPLE.radius - 10, Math.hypot(x - TEMPLE.x, z - TEMPLE.z)))
      .multiplyScalar(0.65 + 0.35 * sun[k]);
    color.toArray(colors, k * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(geometry, groundMaterial());
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, heightAt, sunAt: (x, z) => sample(sun, x, z) };
}
