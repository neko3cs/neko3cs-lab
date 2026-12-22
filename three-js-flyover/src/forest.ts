import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { fbm, noise } from "./noise.ts";
import { type Terrain, WATER_LEVEL, WORLD_SIZE } from "./terrain.ts";

const SPACING = 9;
const CELL = 300;
const NEAR_DISTANCE = 650;
const REFLECTION_DISTANCE = 900;

/** 高さ 1、根元が原点の針葉樹。段ごとに円錐を重ね、外周を不揃いにする。 */
function conifer(tiers: number, sides: number): THREE.BufferGeometry {
  const parts = Array.from({ length: tiers }, (_, tier) => {
    const t = tier / tiers;
    const radius = 0.3 * (1 - t * 0.7);
    const height = tiers === 1 ? 0.92 : 0.46 * (1 - t * 0.3);
    const cone = new THREE.ConeGeometry(radius, height, sides, 1, true);
    const position = cone.getAttribute("position");
    const colors = new Float32Array(position.count * 3);
    for (let k = 0; k < position.count; k++) {
      const rim = position.getY(k) < 0;
      if (rim) {
        const jag = 0.7 + 0.6 * noise(position.getX(k) * 37 + tier * 5, position.getZ(k) * 37);
        position.setXYZ(k, position.getX(k) * jag, position.getY(k), position.getZ(k) * jag);
      }
      colors.fill(rim ? 0.6 : 1.15, k * 3, k * 3 + 3);
    }
    cone.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    cone.translate(0, 0.08 + t * 0.7 + height / 2, 0);
    return cone;
  });
  const tree = mergeGeometries(parts);
  tree.computeVertexNormals();
  return tree;
}

/** 高さ 1、根元が原点の広葉樹。球を崩して葉の塊に見せる。 */
function broadleaf(detail: number): THREE.BufferGeometry {
  const crown = new THREE.IcosahedronGeometry(0.34, detail);
  const position = crown.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  for (let k = 0; k < position.count; k++) {
    const x = position.getX(k);
    const y = position.getY(k);
    const z = position.getZ(k);
    // 同じ座標の頂点は同じ量だけ動かし、面の間に隙間ができないようにする
    const bump = 0.65 + 0.7 * noise(x * 23 + z * 11, y * 23 - z * 7);
    position.setXYZ(k, x * bump, y * bump + 0.4, z * bump);
    colors.fill(0.85 + y * 1.1, k * 3, k * 3 + 3);
  }
  crown.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  crown.computeVertexNormals();
  return crown;
}

interface Tree {
  matrix: THREE.Matrix4;
  color: THREE.Color;
}

type Species = "conifer" | "broadleaf";

interface Cell {
  center: THREE.Vector3;
  near: THREE.InstancedMesh;
  far: THREE.InstancedMesh;
}

export function createForest(terrain: Terrain) {
  const buckets = new Map<string, { species: Species; trees: Tree[] }>();
  const dummy = new THREE.Object3D();
  const half = WORLD_SIZE / 2 - SPACING;

  for (let gz = -half; gz < half; gz += SPACING) {
    for (let gx = -half; gx < half; gx += SPACING) {
      const x = gx + (noise(gx * 0.73, gz * 0.73) - 0.5) * SPACING * 1.6;
      const z = gz + (noise(gx * 0.91 + 50, gz * 0.91) - 0.5) * SPACING * 1.6;
      const y = terrain.heightAt(x, z);
      const slope = Math.hypot(
        terrain.heightAt(x + 6, z) - terrain.heightAt(x - 6, z),
        terrain.heightAt(x, z + 6) - terrain.heightAt(x, z - 6),
      ) / 12;
      // 急斜面と低地の開けた場所には生やさない
      if (slope > 1.1 || y < WATER_LEVEL + 4 || (y < 34 && fbm(x / 130, z / 130, 3) < 0.4)) continue;

      const size = 9 + 11 * fbm(x / 90 + 7, z / 90, 3) * (0.6 + noise(x * 1.7, z * 1.7));
      dummy.position.set(x, y - 1, z);
      dummy.rotation.y = noise(x * 2.3, z * 2.3) * Math.PI * 2;
      dummy.scale.set(size, size, size);
      dummy.updateMatrix();

      const tint = fbm(x / 210 + 31, z / 210, 3);
      const color = new THREE.Color()
        .setHSL(0.33 - tint * 0.16, 0.45, 0.09 + 0.12 * noise(x * 3.1, z * 3.1))
        .multiplyScalar(0.3 + 0.7 * terrain.sunAt(x, z));
      // 広葉樹は低い場所にまとまって生える
      const species: Species = fbm(x / 170 + 90, z / 170, 3) > 0.52 && y < 190 ? "broadleaf" : "conifer";
      if (species === "broadleaf") color.offsetHSL(-0.04, 0.05, 0.035);

      const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)},${species}`;
      const bucket = buckets.get(key) ?? { species, trees: [] };
      bucket.trees.push({ matrix: dummy.matrix.clone(), color });
      buckets.set(key, bucket);
    }
  }

  const geometries = {
    conifer: { near: conifer(4, 9), far: conifer(1, 5) },
    broadleaf: { near: broadleaf(2), far: broadleaf(0) },
  };
  const material = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const group = new THREE.Group();

  function instanced(geometry: THREE.BufferGeometry, trees: Tree[]) {
    const mesh = new THREE.InstancedMesh(geometry, material, trees.length);
    trees.forEach((tree, i) => {
      mesh.setMatrixAt(i, tree.matrix);
      mesh.setColorAt(i, tree.color);
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  }

  const cells: Cell[] = [...buckets.values()].map(({ species, trees }) => {
    const near = instanced(geometries[species].near, trees);
    const far = instanced(geometries[species].far, trees);
    return { center: near.boundingSphere!.center, near, far };
  });

  function setDetail(isNear: (cell: Cell) => boolean) {
    for (const cell of cells) {
      cell.near.visible = isNear(cell);
      cell.far.visible = !cell.near.visible;
    }
  }

  return {
    group,
    /** カメラに近い区画だけ詳細な形状に切り替える。 */
    update(camera: THREE.Camera) {
      setDetail((cell) => cell.center.distanceTo(camera.position) < NEAR_DISTANCE);
    },
    /** 反射用に、近くの区画だけを簡略化した形状で残す。遠くは地形の色で森に見える。 */
    simplify(camera: THREE.Camera) {
      for (const cell of cells) {
        cell.near.visible = false;
        cell.far.visible = cell.center.distanceTo(camera.position) < REFLECTION_DISTANCE;
      }
    },
  };
}
