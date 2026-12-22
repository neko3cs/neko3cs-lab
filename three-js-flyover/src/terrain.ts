import * as THREE from "three";
import { noiseGlsl, sunDirection, time } from "./atmosphere.ts";
import { clamp01, fbm, ridged, smoothstep } from "./noise.ts";
import { surfaceGlsl, type Surfaces } from "./surfaces.ts";

export const WORLD_SIZE = 6000;
const SEGMENTS = 900;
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
  // 谷の中を蛇行する川床を掘る。飛び込む場所は広く深い淵にする
  const angle = Math.atan2(z, x);
  const pool = smoothstep(0.17, 0.08, Math.abs(angle - POOL_ANGLE));
  const fromRiver = Math.abs(Math.hypot(x, z) - valleyRadius(angle) + meander(x, z));
  // 川の両側はなだらかな川原にし、離れるほど山の斜面へ移る
  const bankWidth = 45 + 150 * fbm(x / 240 + 40, z / 240, 3);
  const slope = smoothstep(55, 55 + bankWidth, fromRiver);
  const flood = WATER_LEVEL + 0.8 + detail * 6;
  const ground = flood + (8 + detail * 40 + wall * (mountains * 520 - 40) - flood) * slope;
  const width = (fbm(x / 80 + 9, z / 80, 3) - 0.45) * 26 + 30 * pool;
  const river = smoothstep(66 + width, 16 + width, fromRiver);
  const carved = ground + (-4 - 16 * pool - ground) * river;
  // 寺の敷地は平らにならす
  const terrace = smoothstep(TEMPLE.radius + 55, TEMPLE.radius, Math.hypot(x - TEMPLE.x, z - TEMPLE.z));
  return carved + (TEMPLE.height - carved) * terrace;
}

/** 地形による日なたと日陰を、太陽光にかける。木や石など、影の描画範囲の外でも陰る。 */
export function shadeByTerrain(shader: THREE.WebGLProgramParametersWithUniforms, sunMap: THREE.Texture): void {
  shader.uniforms.sunMap = { value: sunMap };
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform sampler2D sunMap;")
    .replace(
      "#include <lights_fragment_begin>",
      THREE.ShaderChunk.lights_fragment_begin.replace(
        "getDirectionalLightInfo( directionalLight, directLight );",
        `getDirectionalLightInfo( directionalLight, directLight );
        directLight.color *= texture2D(sunMap, vFogWorld.xz / ${WORLD_SIZE.toFixed(1)} + 0.5).r;`,
      ),
    );
}

const groundGlsl = /* glsl */ `
  varying vec3 vGround;
  varying vec3 vGroundNormal;
  varying vec3 vMask;
  uniform float time;
  uniform sampler2D rockMap;
  uniform sampler2D soilMap;
  uniform sampler2D gravelMap;
  vec3 groundBend;
  ${noiseGlsl}
  ${surfaceGlsl}

  /** 水面のゆらぎが川底に集める光。 */
  float caustic(vec2 p) {
    p += vec2(valueNoise(p * 0.5 + time * 0.3), valueNoise(p * 0.5 - time * 0.27 + 9.0)) * 1.7;
    float a = valueNoise(p * 0.9 + time * vec2(0.5, 0.35));
    float b = valueNoise(p * 1.13 - time * vec2(0.4, 0.55) + 7.0);
    return pow(1.0 - abs(a - b), 14.0);
  }

  vec3 groundColor() {
    vec3 p = vGround;
    vec3 n = normalize(vGroundNormal);
    vec4 soil = detail(soilMap, p.xz, 6.0);
    // 石は大きさが決まっているので、重ねる縮尺を近づける
    vec4 pebble = texture2D(gravelMap, p.xz / 3.1);
    vec4 cobble = texture2D(gravelMap, mat2(0.8, 0.6, -0.6, 0.8) * p.xz / 11.0);
    vec4 gravel = mix(pebble, cobble, smoothstep(0.42, 0.6, texture2D(soilMap, p.xz / 60.0).a));
    gravel.xy = gravel.xy * 2.0 - 1.0;
    gravel.w = texture2D(soilMap, p.xz / 37.0).a;
    vec4 rock = rockDetail(rockMap, p, n, 17.0);
    float patches = valueNoise(p.xz / 23.0) * 0.6 + valueNoise(p.xz / 7.0) * 0.4;

    float meadow = smoothstep(0.35, 0.65, vMask.x + (soil.z - 0.5) * 0.7);
    vec3 floorColor = mix(vec3(0.012, 0.014, 0.006), vec3(0.046, 0.050, 0.020), soil.z);
    vec3 grass = mix(vec3(0.018, 0.028, 0.007), vec3(0.120, 0.135, 0.042), soil.z * soil.z * 1.3) * mix(vec3(1.0), vec3(1.35, 1.05, 0.8), patches);
    vec3 color = mix(floorColor, grass, 0.35 + 0.65 * meadow);
    groundBend = vec3(soil.x, 0.0, soil.y) * 0.8;

    // 川原。高さで混ぜ、石のすきまに土が残るようにする
    float shore = smoothstep(${(WATER_LEVEL + 4.2).toFixed(1)}, ${(WATER_LEVEL + 1.6).toFixed(1)}, p.y + (patches - 0.5) * 3.0);
    float pebbles = max(vMask.y, shore);
    pebbles = smoothstep(0.3, 0.6, pebbles + (gravel.z - 0.5) * 0.5);
    vec3 stones = mix(vec3(0.100, 0.092, 0.078), vec3(0.265, 0.248, 0.214), gravel.z) * (0.65 + 0.7 * gravel.w);
    color = mix(color, stones, pebbles);
    groundBend = mix(groundBend, vec3(gravel.x, 0.0, gravel.y) * 0.6, pebbles);

    // 急斜面は岩。水平な地層と、上を向いた面の苔を重ねる
    float cliff = smoothstep(0.70, 0.56, n.y + (rock.w - 0.55) * 0.55 + (patches - 0.5) * 0.25)
      * smoothstep(4.0, 11.0, abs(p.y - ${WATER_LEVEL.toFixed(1)}) + patches * 3.0);
    // 大きな岩盤の凹凸と、雨が流れた縦の筋
    vec4 massif = rockDetail(rockMap, p, n, 95.0);
    float runoff = valueNoise(vec2((p.x - p.z) / 5.0 + massif.w * 6.0, p.y / 60.0));
    vec3 stone = mix(vec3(0.030, 0.028, 0.026), vec3(0.270, 0.245, 0.215), rock.w * rock.w * 1.25) * (0.35 + 0.75 * massif.w + 0.35 * runoff);
    float moss = smoothstep(0.42, 0.72, n.y + massif.y * 0.6 + (rock.w - 0.5) * 0.4 + (patches - 0.5) * 0.4);
    stone = mix(stone, vec3(0.034, 0.046, 0.015) * (0.35 + 1.1 * rock.w), moss * 0.88);
    color = mix(color, stone, cliff);
    groundBend = mix(groundBend, rock.xyz * 1.1 + massif.xyz * 0.9, cliff);

    // 水ぎわは濡れて暗い
    color *= mix(0.42, 1.0, smoothstep(${WATER_LEVEL.toFixed(1)} + 0.1, ${WATER_LEVEL.toFixed(1)} + 1.1, p.y + (patches - 0.5) * 0.8));
    // 木に覆われた場所は空の光も届きにくい
    return color * (1.0 - 0.45 * vMask.z);
  }
`;

function groundMaterial(surfaces: Surfaces, sunMap: THREE.Texture): THREE.Material {
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      time,
      rockMap: { value: surfaces.rock },
      soilMap: { value: surfaces.soil },
      gravelMap: { value: surfaces.gravel },
    });
    shadeByTerrain(shader, sunMap);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 mask;\nvarying vec3 vMask;\nvarying vec3 vGround;\nvarying vec3 vGroundNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = position;\nvGroundNormal = normal;\nvMask = mask;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\n${groundGlsl}`)
      .replace("#include <color_fragment>", "diffuseColor.rgb = groundColor();")
      .replace(
        "#include <normal_fragment_begin>",
        "vec3 normal = normalize((viewMatrix * vec4(normalize(vGroundNormal) + groundBend, 0.0)).xyz);",
      )
      .replace("#include <opaque_fragment>", `
        float depth = ${WATER_LEVEL.toFixed(1)} - vGround.y;
        // 浅いほど輪郭がはっきりした網目になる
        float net = mix(caustic(vGround.xz), 0.12, smoothstep(2.0, 22.0, depth) * 0.6);
        outgoingLight += diffuseColor.rgb * smoothstep(0.0, 1.0, depth) * vec3(2.6, 2.7, 2.4) * (0.4 + 2.2 * net);
        #include <opaque_fragment>`);
  };
  return material;
}

export interface Terrain {
  mesh: THREE.Mesh;
  heightMap: THREE.Texture;
  /** 0 (影) 〜 1 (日なた) */
  sunMap: THREE.Texture;
  heightAt(x: number, z: number): number;
}

function gridTexture(data: Uint8Array | Uint16Array, side: number, type: THREE.TextureDataType): THREE.Texture {
  const texture = new THREE.DataTexture(data, side, side, THREE.RedFormat, type);
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createTerrain(surfaces: Surfaces): Terrain {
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
      // 流れる雲が落とす影のむら
      const cloud = smoothstep(0.24, 0.35, fbm(x / 620 + 14, z / 620 + 3, 4));
      sun[j * side + i] = lit * (0.22 + 0.78 * cloud) * 255;
    }
  }
  const sunMap = gridTexture(new Uint8Array(sun), side, THREE.UnsignedByteType);
  const heightMap = gridTexture(Uint16Array.from(heights, (h) => THREE.DataUtils.toHalfFloat(h)), side, THREE.HalfFloatType);

  const geometry = new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE, SEGMENTS, SEGMENTS);
  geometry.rotateX(-Math.PI / 2);
  const position = geometry.getAttribute("position");
  for (let k = 0; k < position.count; k++) {
    position.setY(k, heights[k]);
  }
  geometry.computeVertexNormals();

  // x: 草地, y: 砂利, z: 木に覆われる度合い
  const mask = new Float32Array(position.count * 3);
  for (let k = 0; k < position.count; k++) {
    const x = position.getX(k);
    const z = position.getZ(k);
    const clearing = smoothstep(0.42, 0.34, fbm(x / 130, z / 130, 3)) * smoothstep(38, 30, heights[k]);
    const yard = smoothstep(TEMPLE.radius - 4, TEMPLE.radius - 22, Math.hypot(x - TEMPLE.x, z - TEMPLE.z) + (fbm(x / 18, z / 18, 3) - 0.45) * 40) * 0.8;
    mask[k * 3] = Math.max(clearing, smoothstep(WATER_LEVEL + 7, WATER_LEVEL + 3, heights[k]));
    mask[k * 3 + 1] = yard;
    mask[k * 3 + 2] = (1 - mask[k * 3]) * (1 - yard);
  }
  geometry.setAttribute("mask", new THREE.BufferAttribute(mask, 3));

  const mesh = new THREE.Mesh(geometry, groundMaterial(surfaces, sunMap));
  mesh.castShadow = mesh.receiveShadow = true;
  return { mesh, heightAt, heightMap, sunMap };
}
