import * as THREE from "three";
import { time } from "./atmosphere.ts";
import { loft } from "./loft.ts";

/** 頭が +z を向く、長さ約 1 の魚。 */
function fishGeometry(): THREE.BufferGeometry {
  const body = loft(
    [
      [-0.46, 0, 0.008, 0.035],
      [-0.34, 0, 0.018, 0.045],
      [-0.12, 0, 0.055, 0.1],
      [0.12, 0, 0.08, 0.135],
      [0.32, 0, 0.068, 0.11],
      [0.45, -0.005, 0.038, 0.062],
      [0.5, -0.01, 0.012, 0.018],
    ],
    22,
    12,
  ).toNonIndexed();
  const back = new THREE.Color(0.020, 0.032, 0.026);
  const flank = new THREE.Color(0.34, 0.38, 0.36);
  const belly = new THREE.Color(0.62, 0.64, 0.60);
  const fin = new THREE.Color(0.10, 0.11, 0.08);
  const color = new THREE.Color();
  const colors: number[] = [];
  const position = body.getAttribute("position");
  for (let k = 0; k < position.count; k++) {
    const y = position.getY(k);
    color.copy(belly).lerp(flank, THREE.MathUtils.smoothstep(y, -0.09, -0.02)).lerp(back, THREE.MathUtils.smoothstep(y, 0.015, 0.075));
    colors.push(color.r, color.g, color.b);
  }

  // ひれは薄い板。[y, z] を 3 点ずつ並べる
  const fins = [
    [0.02, -0.44], [0.17, -0.7], [0.03, -0.58],
    [-0.02, -0.44], [-0.03, -0.58], [-0.17, -0.7],
    [0.03, -0.58], [-0.03, -0.58], [0, -0.44],
    [0.125, 0.12], [0.215, -0.04], [0.095, -0.12],
    [-0.09, -0.1], [-0.16, -0.22], [-0.055, -0.24],
  ].flatMap(([y, z]) => [0, y, z]);
  // 胸びれは左右に開く
  for (const side of [1, -1]) fins.push(side * 0.07, -0.04, 0.26, side * 0.15, -0.1, 0.1, side * 0.07, -0.08, 0.18);
  for (let k = 0; k < fins.length; k += 3) colors.push(fin.r, fin.g, fin.b);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([...position.array, ...fins], 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute([...body.getAttribute("normal").array, ...fins.map((_, i) => (i % 3 === 0 ? 0.6 : i % 3 === 1 ? 0.8 : 0))], 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

function fishMaterial(): THREE.Material {
  const material = new THREE.MeshPhongMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    specular: 0x5a6f6c,
    shininess: 55,
  });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float time;")
      // 尾に向かって大きく体をくねらせる
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        float school = instanceMatrix[3].x + instanceMatrix[3].y;
        transformed.x += sin(time * 11.0 + position.z * 5.0 + school * 3.0) * 0.13 * (0.5 - position.z) * 0.8;`,
      );
  };
  return material;
}

export function createCaughtFish(): THREE.Mesh {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, specular: 0x999999, shininess: 80 });
  const fish = new THREE.Mesh(fishGeometry().scale(0.42, 0.42, 0.42), material);
  fish.rotation.y = Math.PI / 2;
  return fish;
}

const PER_SCHOOL = 260;

/** 渦を巻いて泳ぐ魚の群れ。鳥が近づくと散る。 */
export function createSchools(centers: THREE.Vector3[]) {
  const geometry = fishGeometry();
  const mesh = new THREE.InstancedMesh(geometry, fishMaterial(), centers.length * PER_SCHOOL);
  mesh.frustumCulled = false;
  const dummy = new THREE.Object3D();
  const away = new THREE.Vector3();
  const random = (i: number, n: number) => {
    const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
    return v - Math.floor(v);
  };

  return {
    object: mesh,
    update(seconds: number, bird: THREE.Vector3) {
      centers.forEach((center, school) => {
        const direction = school % 2 === 0 ? 1 : -1;
        for (let n = 0; n < PER_SCHOOL; n++) {
          const i = school * PER_SCHOOL + n;
          const angle = random(i, 1) * Math.PI * 2 + direction * seconds * (0.55 + 0.25 * random(i, 2));
          const radius = 2.5 + 6.5 * random(i, 3);
          dummy.position.set(
            center.x + Math.cos(angle) * radius,
            center.y + (random(i, 4) - 0.5) * 4 + Math.sin(seconds * 1.3 + i) * 0.25,
            center.z + Math.sin(angle) * radius,
          );
          // 泳ぐ向きは円の接線方向
          dummy.rotation.set(0, Math.atan2(-Math.sin(angle) * direction, Math.cos(angle) * direction), 0);
          away.copy(dummy.position).sub(bird);
          const scare = Math.max(0, 1 - away.length() / 7);
          dummy.position.addScaledVector(away.normalize(), scare * scare * 6);
          dummy.scale.setScalar(0.4 + 0.5 * random(i, 5) ** 2);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
