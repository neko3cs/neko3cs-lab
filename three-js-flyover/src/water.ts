import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { sunDirection, time } from "./atmosphere.ts";
import type { Surfaces } from "./surfaces.ts";
import { type Terrain, WATER_LEVEL, WORLD_SIZE } from "./terrain.ts";

const shader = {
  name: "WaterShader",
  uniforms: {
    ...THREE.UniformsLib.fog,
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    time,
    ripples: { value: null },
    gravel: { value: null },
    heightMap: { value: null },
    sunMap: { value: null },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vProjected;
    varying vec3 vWorld;
    #include <fog_pars_vertex>
    void main() {
      vec3 transformed = position;
      vProjected = textureMatrix * vec4(transformed, 1.0);
      vWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;
      gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.0);
      #include <fog_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform sampler2D ripples;
    uniform sampler2D gravel;
    uniform sampler2D heightMap;
    uniform sampler2D sunMap;
    uniform float time;
    varying vec4 vProjected;
    varying vec3 vWorld;
    #include <fog_pars_fragment>

    vec2 wave(vec2 p, float size, vec2 drift) {
      return texture2D(ripples, (p + drift * time) / size).xy * 2.0 - 1.0;
    }

    void main() {
      vec3 toEye = cameraPosition - vWorld;
      float distanceToEye = length(toEye);
      vec3 view = toEye / distanceToEye;
      vec2 p = vWorld.xz;
      vec2 grid = p / ${WORLD_SIZE.toFixed(1)} + 0.5;
      float depth = max(${WATER_LEVEL.toFixed(1)} - texture2D(heightMap, grid).r, 0.0);
      float sunlit = texture2D(sunMap, grid).r;

      // 風の当たり方のむら。穏やかな所は鏡のように、荒れた所はさざ波立つ
      float breeze = smoothstep(0.35, 0.65, texture2D(ripples, p / 410.0 + time * 0.0012).a);
      vec2 slope = wave(p, 47.0, vec2(1.1, 0.6)) * 0.35
        + wave(p, 13.0, vec2(-0.7, 0.9)) * 0.35
        + wave(p, 3.7, vec2(0.5, -0.6)) * 0.3;
      slope *= mix(0.07, 0.24, breeze);
      vec3 normal = normalize(vec3(slope.x, 1.0, slope.y));
      float facing = max(dot(view, normal), 0.0);
      float fresnel = 0.02 + 0.98 * pow(1.0 - facing, 5.0);

      // 細かな波は反射像を縦に引き伸ばす
      vec2 at = vProjected.xy / vProjected.w + slope * vec2(0.10, 0.16);
      float blur = mix(0.002, 0.014, breeze);
      vec3 reflected = texture2D(tDiffuse, at).rgb * 0.34
        + texture2D(tDiffuse, at + vec2(0.0, blur)).rgb * 0.22
        + texture2D(tDiffuse, at - vec2(0.0, blur)).rgb * 0.22
        + texture2D(tDiffuse, at + vec2(0.0, blur * 2.2)).rgb * 0.11
        + texture2D(tDiffuse, at - vec2(0.0, blur * 2.2)).rgb * 0.11;

      // 浅瀬は川底が透け、深いほど水の色になる
      float travel = depth * (1.0 + 1.0 / max(facing, 0.3));
      vec3 through = exp(-travel * vec3(0.52, 0.20, 0.24));
      float stones = texture2D(gravel, (p + slope * depth * 1.5) / 5.0).b;
      vec3 bed = mix(vec3(0.02, 0.018, 0.013), vec3(0.17, 0.15, 0.11), stones) * (0.35 + 0.9 * sunlit);
      vec3 body = color * (0.45 + 0.75 * sunlit);
      vec3 result = mix(mix(body, bed, through), reflected, fresnel);

      // 太陽のきらめき
      vec3 glint = normalize(view + vec3(${sunDirection.toArray().join(", ")}));
      result += vec3(9.0, 7.2, 5.0) * pow(max(dot(normal, glint), 0.0), 700.0) * sunlit;

      // 水ぎわに寄せる薄い泡
      float foam = smoothstep(0.45, 0.0, depth) * smoothstep(0.5, 0.72, texture2D(ripples, p / 6.0 + slope * 0.4 + time * 0.02).b);
      result = mix(result, vec3(0.55, 0.58, 0.58) * (0.3 + 0.8 * sunlit), foam * 0.55);
      gl_FragColor = vec4(result, smoothstep(0.0, 0.25, depth));
      #include <fog_fragment>
    }
  `,
};

export function createWater(surfaces: Surfaces, terrain: Terrain): Reflector {
  const water = new Reflector(new THREE.PlaneGeometry(WORLD_SIZE, WORLD_SIZE), {
    color: new THREE.Color().setRGB(0.010, 0.034, 0.030).getHex(),
    textureWidth: 1280,
    textureHeight: 720,
    multisample: 4,
    clipBias: 0.003,
    shader,
  });
  const material = water.material as THREE.ShaderMaterial;
  material.fog = true;
  material.transparent = true;
  material.uniforms.time = time; // Reflector は uniforms を複製するので、共有の参照に戻す
  material.uniforms.ripples.value = surfaces.ripples;
  material.uniforms.gravel.value = surfaces.gravel;
  material.uniforms.heightMap.value = terrain.heightMap;
  material.uniforms.sunMap.value = terrain.sunMap;
  water.rotation.x = -Math.PI / 2;
  water.position.y = WATER_LEVEL;
  water.renderOrder = -1; // 水しぶきなど他の半透明より先に描く
  return water;
}
