import * as THREE from "three";
import { time } from "./atmosphere.ts";

/** 頭が +z を向く、長さ 1 の魚。 */
function fishGeometry(): THREE.BufferGeometry {
  const body = new THREE.SphereGeometry(0.5, 14, 10).scale(0.22, 0.34, 1);
  const position = body.getAttribute("position");
  const colors = new Float32Array(position.count * 3);
  const back = new THREE.Color(0x3d5a63);
  const belly = new THREE.Color(0xaabcbc);
  const color = new THREE.Color();
  for (let k = 0; k < position.count; k++) {
    color.copy(belly).lerp(back, THREE.MathUtils.smoothstep(position.getY(k), -0.05, 0.1));
    color.toArray(colors, k * 3);
  }
  body.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  const flat = body.toNonIndexed();

  // 尾びれと背びれは三角形を足す
  const fins = [0, 0, -0.45, 0, 0.2, -0.72, 0, -0.2, -0.72, 0, 0.15, 0.12, 0, 0.29, -0.14, 0, 0.14, -0.2];
  const merged = (name: "position" | "normal" | "color", extra: number[]) =>
    new THREE.Float32BufferAttribute([...flat.getAttribute(name).array, ...extra], 3);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", merged("position", fins));
  geometry.setAttribute("normal", merged("normal", Array.from({ length: 6 }, () => [1, 0, 0]).flat()));
  geometry.setAttribute("color", merged("color", Array.from({ length: 6 }, () => [back.r, back.g, back.b]).flat()));
  return geometry;
}

function fishMaterial(): THREE.Material {
  const material = new THREE.MeshPhongMaterial({
    vertexColors: true,
    side: THREE.DoubleSide,
    specular: 0x466873,
    shininess: 40,
    emissive: 0x10242a,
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
        transformed.x += sin(time * 11.0 + position.z * 5.0 + school * 3.0) * 0.13 * (0.5 - position.z);`,
      );
  };
  return material;
}

export function createCaughtFish(): THREE.Mesh {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, specular: 0xffffff, shininess: 80 });
  const fish = new THREE.Mesh(fishGeometry().scale(0.45, 0.45, 0.45), material);
  fish.rotation.y = Math.PI / 2;
  return fish;
}

const PER_SCHOOL = 170;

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
          const radius = 2.5 + 4.5 * random(i, 3);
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
          dummy.scale.setScalar(0.55 + 0.45 * random(i, 5));
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
    },
  };
}
