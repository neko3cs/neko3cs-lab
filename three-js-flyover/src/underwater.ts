import * as THREE from "three";
import { noiseGlsl, sunDirection, time } from "./atmosphere.ts";
import { stoneGeometry } from "./stones.ts";
import { type Terrain, WATER_LEVEL, WORLD_SIZE } from "./terrain.ts";

export const UNDERWATER_COLOR = new THREE.Color(0.012, 0.085, 0.088);

/** 水中から見上げた水面。真上の円内だけ空が透け、外側は水中を映す。 */
function createCeiling(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time },
    vertexShader: /* glsl */ `
      varying vec3 vWorld;
      #include <fog_pars_vertex>
      void main() {
        vec3 transformed = position;
        vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
        gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec3 vWorld;
      #include <fog_pars_fragment>
      ${noiseGlsl}
      float waves(vec2 p) {
        return valueNoise(p * 0.22 + time * vec2(0.5, 0.3)) + 0.6 * valueNoise(p * 0.55 - time * vec2(0.4, 0.7));
      }
      void main() {
        vec3 view = normalize(vWorld - cameraPosition);
        vec2 p = vWorld.xz;
        float center = waves(p);
        vec2 slope = vec2(waves(p + vec2(0.6, 0.0)) - center, waves(p + vec2(0.0, 0.6)) - center);
        float up = dot(view, normalize(vec3(slope.x * 0.9, 1.0, slope.y * 0.9)));
        float window = smoothstep(0.62, 0.74, up);
        vec3 inside = mix(vec3(0.06, 0.24, 0.24), vec3(0.75, 1.0, 1.0), smoothstep(0.72, 1.0, up));
        vec3 outside = vec3(0.010, 0.070, 0.075) + 0.10 * pow(center * 0.625, 4.0);
        vec3 color = mix(outside, inside, window);
        vec3 toSun = normalize(vec3(${sunDirection.x}, ${sunDirection.y + 0.6}, ${sunDirection.z}));
        color += vec3(2.5, 2.3, 1.9) * pow(max(dot(normalize(view + vec3(slope.x, 0.0, slope.y) * 0.5), toSun), 0.0), 60.0);
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
        #include <fog_fragment>
      }
    `,
  });
  const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE).rotateX(Math.PI / 2), material);
  ceiling.position.y = WATER_LEVEL - 0.02;
  return ceiling;
}

const scatter = (i: number, n: number) => {
  const v = Math.sin(i * 91.3 + n * 47.9) * 24634.6345;
  return v - Math.floor(v);
};

/** 太陽の方向に差し込む光の筋。 */
function createRays(centers: THREE.Vector3[]): THREE.InstancedMesh {
  const geometry = new THREE.PlaneGeometry(1, 1).translate(0, -0.5, 0);
  const material = new THREE.ShaderMaterial({
    uniforms: { time },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vSeed;
      varying float vNear;
      void main() {
        vUv = uv;
        vSeed = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.11;
        vec4 view = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
        vNear = -view.z;
        gl_Position = projectionMatrix * view;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      varying vec2 vUv;
      varying float vSeed;
      varying float vNear;
      void main() {
        float across = pow(cos((vUv.x - 0.5) * 3.14159), 3.0);
        // 上下の端をぼかし、板の輪郭を見せない
        float along = smoothstep(0.0, 0.6, vUv.y) * smoothstep(1.0, 0.6, vUv.y);
        float pulse = 0.5 + 0.5 * sin(time * 0.9 + vSeed);
        gl_FragColor = vec4(vec3(0.30, 0.62, 0.55) * across * along * pulse * smoothstep(4.0, 16.0, vNear) * 0.055, 1.0);
      }
    `,
  });
  const count = 150;
  const rays = new THREE.InstancedMesh(geometry, material, count);
  const dummy = new THREE.Object3D();
  const tilt = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), sunDirection.clone().setY(1.1).normalize());
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < count; i++) {
    const center = centers[i % centers.length];
    dummy.position.set(center.x + (scatter(i, 1) - 0.5) * 60, WATER_LEVEL - 0.1, center.z + (scatter(i, 2) - 0.5) * 60);
    dummy.quaternion.setFromAxisAngle(up, scatter(i, 3) * Math.PI).premultiply(tilt);
    dummy.scale.set(1 + 6 * scatter(i, 4) ** 2, 24 + 10 * scatter(i, 5), 1);
    dummy.updateMatrix();
    rays.setMatrixAt(i, dummy.matrix);
  }
  rays.computeBoundingSphere();
  return rays;
}

/** 川底の石と、ゆれる水草。 */
function createRiverbed(terrain: Terrain, centers: THREE.Vector3[], stones: THREE.Material): THREE.Object3D {
  const rocks = new THREE.InstancedMesh(stoneGeometry(7), stones, 700);

  const blade = new THREE.PlaneGeometry(0.11, 1, 1, 8).translate(0, 0.5, 0);
  const weedMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  weedMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.time = time;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nuniform float time;\nvarying float vBlade;")
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
        vBlade = position.y;
        // 先細りにして、株ごとに流れの向きへなびかせる
        transformed.x *= 1.0 - 0.85 * position.y * position.y;
        transformed.x += 0.5 * position.y * position.y;
        float wave = time * 1.6 + instanceMatrix[3].x + instanceMatrix[3].z + position.y * 2.5;
        transformed.x += sin(wave) * 0.35 * position.y * position.y;
        transformed.z += cos(wave * 0.8) * 0.2 * position.y * position.y;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying float vBlade;")
      .replace("#include <color_fragment>", "diffuseColor.rgb = mix(vec3(0.012, 0.022, 0.006), vec3(0.075, 0.110, 0.022), vBlade);");
  };
  const weeds = new THREE.InstancedMesh(blade, weedMaterial, 9000);

  const dummy = new THREE.Object3D();
  function place(i: number, seed: number) {
    const center = centers[i % centers.length];
    const x = center.x + (scatter(i, seed) - 0.5) * 80;
    const z = center.z + (scatter(i, seed + 1) - 0.5) * 80;
    dummy.position.set(x, terrain.heightAt(x, z), z);
    dummy.rotation.set(0, scatter(i, seed + 2) * Math.PI * 2, 0);
  }
  for (let i = 0; i < rocks.count; i++) {
    place(i, 11);
    dummy.scale.setScalar(0.3 + 2.2 * scatter(i, 15) ** 3);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    rocks.setColorAt(i, new THREE.Color().setScalar(0.5 + 0.5 * scatter(i, 16)));
  }
  for (let i = 0; i < weeds.count; i++) {
    // 数本ずつ株にまとめる
    place(Math.floor(i / 24), 21);
    dummy.position.x += (scatter(i, 27) - 0.5) * 2.2;
    dummy.position.z += (scatter(i, 28) - 0.5) * 2.2;
    dummy.rotation.y = scatter(i, 29) * Math.PI;
    dummy.scale.set(0.6 + 0.9 * scatter(i, 31), 0.5 + 2.6 * scatter(Math.floor(i / 24), 33) * (0.5 + 0.5 * scatter(i, 30)), 1);
    dummy.updateMatrix();
    weeds.setMatrixAt(i, dummy.matrix);
  }
  return new THREE.Group().add(rocks, weeds);
}

export function createUnderwater(terrain: Terrain, centers: THREE.Vector3[], stones: THREE.Material): THREE.Group {
  return new THREE.Group().add(createCeiling(), createRays(centers), createRiverbed(terrain, centers, stones));
}
