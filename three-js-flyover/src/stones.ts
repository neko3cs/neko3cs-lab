import * as THREE from "three";
import { fbm } from "./noise.ts";
import { surfaceGlsl, type Surfaces } from "./surfaces.ts";
import { riverPoint, shadeByTerrain, type Terrain, WATER_LEVEL } from "./terrain.ts";

const scatter = (i: number, n: number) => {
  const v = Math.sin(i * 73.7 + n * 39.1) * 31415.9265;
  return v - Math.floor(v);
};

/** 角の丸まった石。 */
export function stoneGeometry(seed: number): THREE.BufferGeometry {
  const geometry = new THREE.IcosahedronGeometry(1, 3);
  const position = geometry.getAttribute("position");
  const p = new THREE.Vector3();
  const normals = new Float32Array(position.count * 3);
  const shape = (v: THREE.Vector3) => {
    const broad = fbm(v.x * 0.9 + seed * 9 + v.z * 0.5, v.y * 0.9 + v.z * 0.8 + 20, 2);
    const fine = fbm(v.x * 2.6 + v.y + seed, v.z * 2.6 - v.y + 40, 4);
    return 0.45 + broad * 0.65 + fine * 0.3;
  };
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const flatten = new THREE.Vector3(1.15, 0.62, 0.9);
  for (let k = 0; k < position.count; k++) {
    p.fromBufferAttribute(position, k).normalize();
    // 接線方向へ少しずらした 2 点から、なめらかな法線を求める
    a.set(-p.z, 0, p.x);
    if (a.lengthSq() < 0.01) a.set(1, 0, 0);
    a.normalize();
    b.crossVectors(p, a);
    const at = p.clone().multiplyScalar(shape(p)).multiply(flatten);
    a.multiplyScalar(0.03).add(p).normalize();
    b.multiplyScalar(0.03).add(p).normalize();
    a.multiplyScalar(shape(a)).multiply(flatten).sub(at);
    b.multiplyScalar(shape(b)).multiply(flatten).sub(at);
    a.cross(b).normalize();
    if (a.dot(p) < 0) a.negate();
    a.toArray(normals, k * 3);
    position.setXYZ(k, at.x, at.y, at.z);
  }
  geometry.setAttribute("normal", new THREE.BufferAttribute(normals, 3));
  return geometry;
}

export function stoneMaterial(surfaces: Surfaces, terrain: Terrain): THREE.Material {
  const material = new THREE.MeshLambertMaterial();
  material.onBeforeCompile = (shader) => {
    shader.uniforms.rockMap = { value: surfaces.rock };
    shadeByTerrain(shader, terrain.sunMap);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vStoneNormal;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvStoneNormal = mat3(instanceMatrix) * normal;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vStoneNormal;\nuniform sampler2D rockMap;\n${surfaceGlsl}`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        vec3 stoneNormal = normalize(vStoneNormal);
        vec4 rock = rockDetail(rockMap, vFogWorld, stoneNormal, 5.0);
        diffuseColor.rgb *= mix(vec3(0.05, 0.047, 0.042), vec3(0.34, 0.32, 0.285), rock.w * rock.w * 1.3);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.062, 0.02), 0.6 * smoothstep(0.7, 0.98, stoneNormal.y + rock.y * 0.5) * step(${WATER_LEVEL.toFixed(1)}, vFogWorld.y));
        // 水に洗われる高さまでは黒く濡れている
        diffuseColor.rgb *= mix(0.45, 1.0, smoothstep(0.1, 0.5, vFogWorld.y - ${WATER_LEVEL.toFixed(1)}) + step(vFogWorld.y, ${(WATER_LEVEL - 0.6).toFixed(1)}));`)
      .replace("#include <opaque_fragment>", `
        // 水中では水面で散った光が回り込む
        outgoingLight += diffuseColor.rgb * smoothstep(0.0, 1.5, ${WATER_LEVEL.toFixed(1)} - vFogWorld.y) * vec3(1.9, 2.0, 1.8) * (0.35 + 0.45 * stoneNormal.y);
        #include <opaque_fragment>`)
      .replace(
        "#include <normal_fragment_begin>",
        "vec3 normal = normalize((viewMatrix * vec4(stoneNormal + rock.xyz, 0.0)).xyz);",
      );
  };
  return material;
}

/** 川岸と浅瀬に転がる石。 */
export function createShoreStones(terrain: Terrain, material: THREE.Material): THREE.Object3D {
  const group = new THREE.Group();
  const center = new THREE.Vector3();
  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  for (let shape = 0; shape < 3; shape++) {
    const matrices: THREE.Matrix4[] = [];
    // 映像に映る区間の川に沿って撒く
    for (let i = 0; i < 9000; i++) {
      const angle = -0.15 + 1.5 * scatter(i, shape * 10 + 1);
      riverPoint(angle, center);
      const away = (scatter(i, shape * 10 + 2) - 0.5) * 250;
      const x = center.x + Math.cos(angle) * away;
      const z = center.z + Math.sin(angle) * away;
      const y = terrain.heightAt(x, z);
      if (y < WATER_LEVEL - 1.6 || y > WATER_LEVEL + 3.2) continue;
      if (fbm(x / 30, z / 30 + 60, 3) < 0.4) continue;
      const size = 0.25 + 2.4 * scatter(i, shape * 10 + 3) ** 5;
      dummy.position.set(x, y + size * 0.12, z);
      dummy.rotation.set((scatter(i, 5) - 0.5) * 0.5, scatter(i, 6) * 6.28, (scatter(i, 7) - 0.5) * 0.5);
      dummy.scale.setScalar(size);
      dummy.updateMatrix();
      matrices.push(dummy.matrix.clone());
    }
    const mesh = new THREE.InstancedMesh(stoneGeometry(shape), material, matrices.length);
    matrices.forEach((matrix, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.setScalar(0.65 + 0.6 * scatter(i, 8)));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}
