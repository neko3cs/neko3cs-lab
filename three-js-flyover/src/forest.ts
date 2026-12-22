import * as THREE from "three";
import { broadleaf, conifer, leafCluster, needleBranch } from "./foliage.ts";
import { fbm, noise, smoothstep } from "./noise.ts";
import { shadeByTerrain, TEMPLE, type Terrain, WATER_LEVEL, WORLD_SIZE } from "./terrain.ts";

const SPACING = 6.6;
const CELL = 200;
const NEAR_DISTANCE = 210;
const MID_DISTANCE = 620;
const VARIANTS = 4;

type Species = "conifer" | "broadleaf";

interface Trees {
  species: Species;
  matrices: number[];
  colors: number[];
}

interface Cell {
  center: THREE.Vector3;
  near: THREE.InstancedMesh;
  mid: THREE.InstancedMesh;
  far: THREE.InstancedMesh;
}

/** 木を真横から写した絵を横に並べる。遠くの木はこの絵を貼った板で済ませる。 */
function photograph(renderer: THREE.WebGLRenderer, trees: THREE.BufferGeometry[], map: THREE.Texture): THREE.Texture {
  const target = new THREE.WebGLRenderTarget(192 * trees.length, 384, {
    type: THREE.HalfFloatType,
    samples: 4,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    anisotropy: 4,
  });
  const scene = new THREE.Scene();
  const material = new THREE.MeshBasicMaterial({ map, vertexColors: true, alphaTest: 0.4, side: THREE.DoubleSide });
  trees.forEach((tree, i) => {
    const mesh = new THREE.Mesh(tree, material);
    mesh.position.x = i;
    scene.add(mesh);
  });
  const camera = new THREE.OrthographicCamera(-0.5, trees.length - 0.5, 1.1, 0, 0, 4);
  camera.position.z = 2;
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  return target.texture;
}

export function createForest(renderer: THREE.WebGLRenderer, terrain: Terrain) {
  const buckets = new Map<string, Trees>();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const half = WORLD_SIZE / 2 - SPACING;

  for (let gz = -half; gz < half; gz += SPACING) {
    for (let gx = -half; gx < half; gx += SPACING) {
      const x = gx + (noise(gx * 0.73, gz * 0.73) - 0.5) * SPACING * 1.8;
      const z = gz + (noise(gx * 0.91 + 50, gz * 0.91) - 0.5) * SPACING * 1.8;
      const y = terrain.heightAt(x, z);
      const slope = Math.hypot(
        terrain.heightAt(x + 6, z) - terrain.heightAt(x - 6, z),
        terrain.heightAt(x, z + 6) - terrain.heightAt(x, z - 6),
      ) / 12;
      // 急斜面と川原には生やさない
      if (slope > 1.05 || y < WATER_LEVEL + 1.8 || Math.hypot(x - TEMPLE.x, z - TEMPLE.z) < TEMPLE.radius + 4) continue;
      // 川岸と低地の開けた場所は、まばらな低木にする
      const open = y < WATER_LEVEL + 3 || (y < 34 && fbm(x / 130, z / 130, 3) < 0.36);
      const chance = noise(x * 4.7, z * 4.7);
      if (chance < (open ? 0.55 : 0.08)) continue;

      // 高い所ほど風当たりが強く、木は低くまばらになる。尾根の上にはほとんど生えない
      const exposed = smoothstep(130, 300, y);
      const around = (terrain.heightAt(x + 28, z) + terrain.heightAt(x - 28, z) + terrain.heightAt(x, z + 28) + terrain.heightAt(x, z - 28)) / 4;
      const crest = smoothstep(1.5, 7, y - around);
      if (chance < exposed * 0.45 + crest * (0.6 + 0.4 * exposed)) continue;

      const vigor = noise(x * 1.7, z * 1.7);
      const size = open ? 1.5 + 4 * vigor * vigor : (9 + 15 * fbm(x / 90 + 7, z / 90, 3)) * (0.55 + 0.75 * vigor) * (1 - 0.55 * exposed);
      const girth = 0.85 + 0.45 * exposed + 0.35 * noise(x * 2.9 + 9, z * 2.9);
      // 広葉樹は低い場所にまとまって生える
      const species: Species = open || (fbm(x / 170 + 90, z / 170, 3) + (chance - 0.5) * 0.16 > 0.5 && y < 190) ? "broadleaf" : "conifer";

      dummy.position.set(x, y - 0.4, z);
      dummy.rotation.set((noise(x, z * 1.3) - 0.5) * 0.1, noise(x * 2.3, z * 2.3) * Math.PI * 2, (noise(x * 1.3, z) - 0.5) * 0.1);
      dummy.scale.set(size * girth, size, size * girth);
      dummy.updateMatrix();

      const tone = noise(x * 3.1, z * 3.1);
      const region = fbm(x / 210 + 31, z / 210, 3);
      if (species === "conifer") {
        color.setRGB(0.050 + 0.045 * region, 0.074 + 0.030 * region, 0.030 + 0.010 * region);
      } else {
        color.setRGB(0.062 + 0.095 * region * tone, 0.094 + 0.045 * region, 0.024 + 0.012 * tone);
      }
      color.multiplyScalar(1.5 * (0.65 + 0.7 * tone));

      const key = `${Math.floor(x / CELL)},${Math.floor(z / CELL)},${species}`;
      const bucket = buckets.get(key) ?? { species, matrices: [], colors: [] };
      bucket.matrices.push(...dummy.matrix.elements);
      bucket.colors.push(color.r, color.g, color.b);
      buckets.set(key, bucket);
    }
  }

  /** 葉の板を使う材質。alphaTest で葉の形に抜く。 */
  function leaves(map: THREE.Texture, billboard = false) {
    const material = new THREE.MeshLambertMaterial({
      map,
      vertexColors: true,
      side: THREE.DoubleSide,
      alphaTest: billboard ? 0.3 : 0.35,
      alphaToCoverage: true,
    });
    material.onBeforeCompile = (shader) => {
      shadeByTerrain(shader, terrain.sunMap);
      shader.fragmentShader = shader.fragmentShader
        // 裏面でも法線を反転させず、樹冠全体の陰影を保つ
        .replace("#include <normal_fragment_begin>", "#include <normal_fragment_begin>\nnormal = normalize(vNormal);")
        // 逆光のとき、葉を透けた黄緑の光を足す
        .replace(
          "#include <lights_fragment_end>",
          `#include <lights_fragment_end>
          #if NUM_DIR_LIGHTS > 0
            float against = pow(saturate(dot(-geometryViewDir, directionalLights[0].direction)), 3.0);
            reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * vec3(1.15, 1.0, 0.45) * RECIPROCAL_PI * (0.12 + 0.9 * against);
          #endif`,
        );
      if (billboard) {
        shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>", `
          // 板をカメラの方へ向ける。傾きと向きは instanceMatrix の拡大率だけを残して打ち消す
          vec3 root = instanceMatrix[3].xyz;
          mat3 turn = mat3(instanceMatrix);
          vec3 stretch = vec3(length(turn[0]), length(turn[1]), length(turn[2]));
          vec2 toEye = normalize(cameraPosition.xz - root.xz);
          vec3 side = vec3(toEye.y, 0.0, -toEye.x);
          float pick = fract(root.x * 0.137 + root.z * 0.291);
          float flip = pick * 8.0 - floor(pick * 8.0) < 0.5 ? 1.0 : -1.0;
          vMapUv.x = (floor(pick * ${VARIANTS}.0) + 0.5 + position.x * flip) / ${VARIANTS}.0;
          vec3 offset = side * position.x * stretch.x + vec3(0.0, position.y * stretch.y, 0.0);
          vec3 transformed = (transpose(turn) * offset) / (stretch * stretch);
          vNormal = normalize((viewMatrix * vec4(side * position.x * 1.8 + vec3(toEye.x, 0.0, toEye.y) * 0.55 + vec3(0.0, 0.25 + 0.5 * position.y, 0.0), 0.0)).xyz);`);
        shader.fragmentShader = shader.fragmentShader.replace("#include <map_fragment>", `
          vec4 tree = texture2D(map, vMapUv);
          diffuseColor.rgb *= tree.rgb / max(tree.a, 0.02);
          diffuseColor.a = min(tree.a * 1.5, 1.0);`);
      }
    };
    return material;
  }

  const variants = <T>(make: (seed: number) => T) => Array.from({ length: VARIANTS }, (_, i) => make(i));
  const card = new THREE.PlaneGeometry(1, 1.1).translate(0, 0.55, 0);
  card.setAttribute("color", new THREE.Float32BufferAttribute(new Array(12).fill(1), 3));

  function kind(map: THREE.Texture, near: THREE.BufferGeometry[], mid: THREE.BufferGeometry[]) {
    return { near, mid, material: leaves(map), far: leaves(photograph(renderer, near, map), true) };
  }
  const kinds = {
    conifer: kind(needleBranch(), variants((i) => conifer(17, 7, 30 + i)), variants((i) => conifer(9, 5, 30 + i))),
    broadleaf: kind(leafCluster(), variants((i) => broadleaf(190, 40 + i)), variants((i) => broadleaf(56, 40 + i))),
  };
  const group = new THREE.Group();

  const cells: Cell[] = [...buckets.values()].map(({ species, matrices, colors }, index) => {
    const matrix = new THREE.InstancedBufferAttribute(new Float32Array(matrices), 16);
    const tint = new THREE.InstancedBufferAttribute(new Float32Array(colors), 3);
    const instanced = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
      const mesh = new THREE.InstancedMesh(geometry, material, 0);
      mesh.count = matrices.length / 16;
      mesh.instanceMatrix = matrix;
      mesh.instanceColor = tint;
      mesh.computeBoundingSphere();
      group.add(mesh);
      return mesh;
    };
    const { near: nearShapes, mid: midShapes, material, far: farMaterial } = kinds[species];
    const near = instanced(nearShapes[index % VARIANTS], material);
    const mid = instanced(midShapes[index % VARIANTS], material);
    const far = instanced(card, farMaterial);
    near.castShadow = near.receiveShadow = true;
    mid.castShadow = mid.receiveShadow = true;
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
    /** 反射用に、すべての木を板 1 枚で描く。 */
    simplify() {
      for (const cell of cells) {
        cell.near.visible = cell.mid.visible = false;
        cell.far.visible = true;
      }
    },
  };
}
