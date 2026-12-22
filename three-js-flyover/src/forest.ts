import * as THREE from "three";
import { broadleaf, conifer, leafCluster, needleBranch } from "./foliage.ts";
import { fbm, noise } from "./noise.ts";
import { TEMPLE, type Terrain, WATER_LEVEL, WORLD_SIZE } from "./terrain.ts";

const SPACING = 9;
const CELL = 300;
const NEAR_DISTANCE = 420;
const MID_DISTANCE = 1150;
const REFLECTION_DISTANCE = 900;

/** 遠景用の、6 角形の円錐 1 つだけの木。 */
function distantTree(radius: number, height: number): THREE.BufferGeometry {
  const cone = new THREE.ConeGeometry(radius, height, 6, 1, true);
  cone.translate(0, height / 2 + 0.08, 0);
  return cone;
}

interface Tree {
  matrix: THREE.Matrix4;
  color: THREE.Color;
}

type Species = "conifer" | "broadleaf";

interface Cell {
  center: THREE.Vector3;
  near: THREE.InstancedMesh;
  mid: THREE.InstancedMesh;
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
      if (slope > 1.1 || y < WATER_LEVEL + 1.5 || Math.hypot(x - TEMPLE.x, z - TEMPLE.z) < TEMPLE.radius + 4) continue;
      // 川岸と低地の開けた場所は、まばらな低木にする
      const open = y < WATER_LEVEL + 5 || (y < 34 && fbm(x / 130, z / 130, 3) < 0.4);
      if (open && noise(x * 4.7, z * 4.7) < 0.35) continue;

      const size = open
        ? 2 + 4 * noise(x * 1.7, z * 1.7)
        : 9 + 11 * fbm(x / 90 + 7, z / 90, 3) * (0.6 + noise(x * 1.7, z * 1.7));
      dummy.position.set(x, y - 1, z);
      dummy.rotation.y = noise(x * 2.3, z * 2.3) * Math.PI * 2;
      dummy.scale.set(size, size, size);
      dummy.updateMatrix();

      const tint = fbm(x / 210 + 31, z / 210, 3);
      const color = new THREE.Color()
        .setHSL(0.33 - tint * 0.16, 0.45, 0.09 + 0.12 * noise(x * 3.1, z * 3.1))
        .multiplyScalar(0.55 + 0.45 * terrain.sunAt(x, z));
      // 広葉樹は低い場所にまとまって生える
      const species: Species = open || (fbm(x / 170 + 90, z / 170, 3) > 0.52 && y < 190) ? "broadleaf" : "conifer";
      if (species === "broadleaf") color.offsetHSL(-0.04, 0.05, 0.035);

      const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)},${species}`;
      const bucket = buckets.get(key) ?? { species, trees: [] };
      bucket.trees.push({ matrix: dummy.matrix.clone(), color });
      buckets.set(key, bucket);
    }
  }

  /** 葉の板を使う材質。alphaTest で葉の形に抜く。 */
  function leaves(map: THREE.Texture) {
    const material = new THREE.MeshLambertMaterial({
      map,
      vertexColors: true,
      side: THREE.DoubleSide,
      alphaTest: 0.35,
      alphaToCoverage: true,
    });
    material.onBeforeCompile = (shader) => {
      // 裏面でも法線を反転させず、樹冠全体の陰影を保つ
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        "#include <normal_fragment_begin>\nnormal = normalize(vNormal);",
      );
    };
    return material;
  }

  const distant = new THREE.MeshLambertMaterial();
  const kinds = {
    conifer: {
      material: leaves(needleBranch()),
      near: conifer(10, 6),
      mid: conifer(4, 5),
      far: distantTree(0.24, 0.9),
    },
    broadleaf: {
      material: leaves(leafCluster()),
      near: broadleaf(56),
      mid: broadleaf(14),
      far: distantTree(0.36, 0.75),
    },
  };
  const group = new THREE.Group();

  function instanced(geometry: THREE.BufferGeometry, material: THREE.Material, trees: Tree[], brightness: number) {
    const mesh = new THREE.InstancedMesh(geometry, material, trees.length);
    const color = new THREE.Color();
    trees.forEach((tree, i) => {
      mesh.setMatrixAt(i, tree.matrix);
      mesh.setColorAt(i, color.copy(tree.color).multiplyScalar(brightness));
    });
    mesh.computeBoundingSphere();
    group.add(mesh);
    return mesh;
  }

  const cells: Cell[] = [...buckets.values()].map(({ species, trees }) => {
    const kind = kinds[species];
    const near = instanced(kind.near, kind.material, trees, 2);
    const mid = instanced(kind.mid, kind.material, trees, 2);
    const far = instanced(kind.far, distant, trees, 1.1);
    near.castShadow = near.receiveShadow = true;
    mid.castShadow = mid.receiveShadow = true;
    far.receiveShadow = true;
    return { center: near.boundingSphere!.center, near, mid, far };
  });

  return {
    group,
    /** カメラからの距離に応じて形状の細かさを切り替える。 */
    update(camera: THREE.Camera) {
      for (const cell of cells) {
        const distance = cell.center.distanceTo(camera.position);
        cell.near.visible = distance < NEAR_DISTANCE;
        cell.mid.visible = !cell.near.visible && distance < MID_DISTANCE;
        cell.far.visible = distance >= MID_DISTANCE;
      }
    },
    /** 反射用に、近くの区画だけを簡略化した形状で残す。遠くは地形の色で森に見える。 */
    simplify(camera: THREE.Camera) {
      for (const cell of cells) {
        cell.near.visible = cell.mid.visible = false;
        cell.far.visible = cell.center.distanceTo(camera.position) < REFLECTION_DISTANCE;
      }
    },
  };
}
