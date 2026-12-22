import * as THREE from "three";
import { Reflector } from "three/addons/objects/Reflector.js";
import { noiseGlsl, time } from "./atmosphere.ts";

const shader = {
  name: "WaterShader",
  uniforms: {
    ...THREE.UniformsLib.fog,
    color: { value: null },
    tDiffuse: { value: null },
    textureMatrix: { value: null },
    time,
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
    uniform float time;
    varying vec4 vProjected;
    varying vec3 vWorld;
    #include <fog_pars_fragment>
    ${noiseGlsl}

    float waves(vec2 p) {
      return valueNoise(p * 0.09 + time * vec2(0.21, 0.13))
        + 0.5 * valueNoise(p * 0.23 - time * vec2(0.17, 0.29));
    }

    void main() {
      vec3 toEye = cameraPosition - vWorld;
      float distanceToEye = length(toEye);
      vec3 view = toEye / distanceToEye;
      // 遠くの波は画素より細かくなってちらつくので弱める
      float strength = 0.9 / (1.0 + distanceToEye / 350.0);
      vec2 p = vWorld.xz;
      float center = waves(p);
      vec2 slope = vec2(waves(p + vec2(1.0, 0.0)) - center, waves(p + vec2(0.0, 1.0)) - center) * strength;
      vec3 normal = normalize(vec3(-slope.x, 1.0, -slope.y));
      vec3 reflected = texture2D(tDiffuse, vProjected.xy / vProjected.w + slope * 0.12).rgb;
      // 浅い角度で見るほど反射が強くなる
      float fresnel = 0.12 + 0.88 * pow(1.0 - max(dot(view, normal), 0.0), 4.0);
      gl_FragColor = vec4(mix(color, reflected, fresnel), 1.0);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      #include <fog_fragment>
    }
  `,
};

export function createWater(size: number): Reflector {
  const water = new Reflector(new THREE.PlaneGeometry(size, size), {
    color: 0x0d2226,
    textureWidth: 768,
    textureHeight: 768,
    multisample: 0,
    clipBias: 0.003,
    shader,
  });
  const material = water.material as THREE.ShaderMaterial;
  material.fog = true;
  material.uniforms.time = time; // Reflector は uniforms を複製するので、共有の参照に戻す
  water.rotation.x = -Math.PI / 2;
  return water;
}
