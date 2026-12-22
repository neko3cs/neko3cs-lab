import * as THREE from "three";
import { sunDirection } from "./atmosphere.ts";
import { clamp01, fbm, ridged, smoothstep } from "./noise.ts";

export const WORLD_SIZE = 6000;
const SEGMENTS = 640;
const STEP = WORLD_SIZE / SEGMENTS;
export const WATER_LEVEL = 6;

/** 中心からの角度に対する、谷 (飛行コース) の半径。 */
export function valleyRadius(angle: number): number {
  return 1500 + 260 * Math.sin(angle * 3) + 140 * Math.cos(angle * 5 + 1);
}

function rawHeight(x: number, z: number): number {
  const fromValley = Math.abs(Math.hypot(x, z) - valleyRadius(Math.atan2(z, x)));
  const wall = smoothstep(40, 650, fromValley);
  const mountains = ridged(x / 900 + 11.3, z / 900 + 4.7, 6);
  const detail = fbm(x / 160, z / 160, 4);
  const ground = 8 + detail * 40 + wall * (mountains * 520 - 40);
  // 谷の中を蛇行する川床を掘る
  const meander = (fbm(x / 260 + 3, z / 260, 3) - 0.5) * 220;
  const river = smoothstep(75, 18, Math.abs(Math.hypot(x, z) - valleyRadius(Math.atan2(z, x)) + meander));
  return ground + (-4 - ground) * river;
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
  const color = new THREE.Color();
  for (let k = 0; k < position.count; k++) {
    const x = position.getX(k);
    const z = position.getZ(k);
    color
      .copy(forest)
      .lerp(meadow, smoothstep(45, 20, heights[k]) * fbm(x / 60, z / 60, 3))
      .lerp(shore, smoothstep(WATER_LEVEL + 7, WATER_LEVEL + 1, heights[k]))
      .lerp(rock, smoothstep(0.66, 0.48, normal.getY(k) + (fbm(x / 25, z / 25, 3) - 0.5) * 0.2))
      .multiplyScalar(0.45 + 0.55 * sun[k]);
    color.toArray(colors, k * 3);
  }
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));

  const mesh = new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ vertexColors: true }));
  return { mesh, heightAt, sunAt: (x, z) => sample(sun, x, z) };
}
