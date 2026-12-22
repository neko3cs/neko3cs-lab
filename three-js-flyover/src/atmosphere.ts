import * as THREE from "three";
import { bake } from "./bake.ts";

export const sunDirection = new THREE.Vector3(-0.72, 0.66, -0.55).normalize();
const sunGlsl = `vec3(${sunDirection.toArray().join(", ")})`;

const WATER_LEVEL_GLSL = "6.0"; // terrain.ts の WATER_LEVEL と揃える

/** 経過秒。波や水草の動きで共有する。 */
export const time = { value: 0 };

export const noiseGlsl = /* glsl */ `
  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
      f.y);
  }
`;

// 空と霧で同じ色の式を使い、遠景が地平線に溶けるようにする。値はリニアの明るさ
const hazeColor = /* glsl */ `
  vec3 hazeColor(vec3 ray) {
    float toSun = max(dot(ray, ${sunGlsl}), 0.0);
    return vec3(0.40, 0.52, 0.68) + vec3(0.62, 0.42, 0.20) * pow(toSun, 3.0) + vec3(0.9, 0.62, 0.32) * pow(toSun, 14.0);
  }
`;

/** three.js 標準の霧を、空気による散乱と谷にたまる霧に置き換える。マテリアル生成前に呼ぶこと。 */
export function installHeightFog(): void {
  THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
    #ifdef USE_FOG
      varying vec3 vFogWorld;
    #endif
  `;
  THREE.ShaderChunk.fog_vertex = /* glsl */ `
    #ifdef USE_FOG
      vec4 fogPosition = vec4(transformed, 1.0);
      #ifdef USE_INSTANCING
        fogPosition = instanceMatrix * fogPosition;
      #endif
      vFogWorld = (modelMatrix * fogPosition).xyz;
    #endif
  `;
  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
    #ifdef USE_FOG
      varying vec3 vFogWorld;
      ${hazeColor}
    #endif
  `;
  THREE.ShaderChunk.fog_fragment = /* glsl */ `
    #ifdef USE_FOG
      vec3 fogRay = vFogWorld - cameraPosition;
      float fogDistance = length(fogRay);
      vec3 fogDirection = fogRay / fogDistance;
      if (cameraPosition.y < ${WATER_LEVEL_GLSL} && vFogWorld.y < ${WATER_LEVEL_GLSL} + 0.5) {
        // 水は赤い光から先に吸収する。見上げるほど明るい
        gl_FragColor.rgb *= exp(-fogDistance * vec3(0.066, 0.027, 0.024));
        vec3 murk = vec3(0.022, 0.068, 0.088) * (0.10 + 2.9 * smoothstep(-0.7, 0.9, fogDirection.y));
        gl_FragColor.rgb += murk * (1.0 - exp(-fogDistance * 0.036));
      } else {
        float falloff = 1.0 / 30.0;
        float rise = fogRay.y * falloff;
        // 視線に沿って「高さで指数減衰する密度」を積分する
        float integral = abs(rise) > 0.001 ? (1.0 - exp(-rise)) / rise : 1.0;
        float mist = 0.00035 * exp(-max(cameraPosition.y - 14.0, 0.0) * falloff) * integral * fogDistance;
        // 青い光ほど強く散乱するので、遠い山は青く霞む
        vec3 through = exp(-mist - fogDistance * vec3(0.000062, 0.000088, 0.000135));
        gl_FragColor.rgb = gl_FragColor.rgb * through + hazeColor(fogDirection) * (1.0 - through);
      }
    #endif
  `;
}

const WIDTH = 4096;
const HEIGHT = 1024;

/** 空の全周を一度だけ描いておく。雲は厚みのある層の中を視線に沿って積分する。 */
function bakeSky(renderer: THREE.WebGLRenderer): THREE.Texture {
  return bake(
    renderer,
    WIDTH,
    HEIGHT,
    /* glsl */ `
      varying vec2 vUv;
      ${hazeColor}
      const float BOTTOM = 1000.0;
      const float TOP = 2300.0;

      float hash31(vec3 p) {
        p = fract(p * 0.1031);
        p += dot(p, p.zyx + 31.32);
        return fract((p.x + p.y) * p.z);
      }
      float noise3(vec3 p) {
        vec3 i = floor(p);
        vec3 f = p - i;
        f = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(mix(hash31(i), hash31(i + vec3(1, 0, 0)), f.x), mix(hash31(i + vec3(0, 1, 0)), hash31(i + vec3(1, 1, 0)), f.x), f.y),
          mix(mix(hash31(i + vec3(0, 0, 1)), hash31(i + vec3(1, 0, 1)), f.x), mix(hash31(i + vec3(0, 1, 1)), hash31(i + vec3(1, 1, 1)), f.x), f.y),
          f.z);
      }
      const mat3 turn = mat3(0.0, 0.8, 0.6, -0.8, 0.36, -0.48, -0.6, -0.48, 0.64);
      float fbm3(vec3 p, int octaves) {
        float sum = 0.0;
        float amplitude = 0.5;
        for (int i = 0; i < octaves; i++) {
          sum += noise3(p) * amplitude;
          p = turn * p * 2.03;
          amplitude *= 0.5;
        }
        return sum;
      }
      float density(vec3 p, int octaves) {
        float level = (p.y - BOTTOM) / (TOP - BOTTOM);
        if (level < 0.0 || level > 1.0) return 0.0;
        // 底は平ら、上へ行くほどすぼむ積雲の形
        float cover = fbm3(vec3(p.x, 0.0, p.z) / 2100.0 + 5.3, 3);
        float profile = smoothstep(0.0, 0.07, level) * (1.0 - level);
        float shape = cover * 1.5 - 0.735 - 0.36 * level + profile * 0.12;
        if (shape < -0.12) return 0.0;
        return clamp((shape + (fbm3(p / 420.0, octaves) - 0.5) * 0.62) * 5.0, 0.0, 1.0) * smoothstep(0.0, 0.07, level);
      }
      float henyey(float c, float g) {
        return (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.0796;
      }

      void main() {
        float azimuth = vUv.x * 6.2831853;
        float elevation = vUv.y * vUv.y * 1.5707963; // 地平線の近くほど細かく持つ
        vec3 ray = vec3(cos(azimuth) * cos(elevation), sin(elevation), sin(azimuth) * cos(elevation));
        vec3 sun = ${sunGlsl};
        float toSun = dot(ray, sun);

        vec3 zenith = vec3(0.060, 0.155, 0.400);
        float air = exp(-ray.y * 3.6);
        vec3 color = mix(zenith, hazeColor(ray), air) + vec3(1.0, 0.78, 0.5) * 0.35 * pow(max(toSun, 0.0), 40.0);

        // 高い空の薄い筋雲
        if (ray.y > 0.02) {
          vec2 p = ray.xz / (ray.y + 0.05) * 1.1;
          p = mat2(0.9, 0.43, -0.43, 0.9) * p;
          float streaks = fbm3(vec3(p.x * 0.8, p.y * 4.5 + fbm3(vec3(p, 1.0), 4) * 3.0, 7.0), 6);
          float veil = smoothstep(0.47, 0.8, streaks) * smoothstep(0.35, 0.65, fbm3(vec3(p * 0.5, 2.0), 3));
          color = mix(color, vec3(1.0, 0.96, 0.92) * 1.15, veil * 0.5 * smoothstep(0.02, 0.3, ray.y));
        }

        if (ray.y > 0.02) {
          float near = BOTTOM / ray.y;
          float far = min(TOP / ray.y, near + 9000.0);
          const int STEPS = 110;
          float size = (far - near) / float(STEPS);
          float t = near + size * hash31(vec3(gl_FragCoord.xy, 1.0));
          float through = 1.0;
          vec3 light = vec3(0.0);
          float phase = mix(henyey(toSun, 0.75), henyey(toSun, -0.15), 0.6) * 6.0 + 0.55;
          for (int i = 0; i < STEPS && through > 0.01; i++, t += size) {
            vec3 p = ray * t;
            float d = density(p, 6);
            if (d <= 0.0) continue;
            float toLight = 0.0;
            float reach = 45.0;
            for (int j = 0; j < 6; j++) {
              toLight += density(p + sun * reach, 4) * reach * 0.8;
              reach *= 1.75;
            }
            // 雲の中で何度も散乱した光は、奥まで弱く届く
            float beam = exp(-toLight * 0.011) + 0.35 * exp(-toLight * 0.0026);
            float level = (p.y - BOTTOM) / (TOP - BOTTOM);
            vec3 glow = vec3(2.05, 1.72, 1.35) * beam * phase + vec3(0.26, 0.33, 0.44) * (0.55 + 0.9 * level);
            float absorbed = 1.0 - exp(-d * size * 0.013);
            light += through * absorbed * glow;
            through *= 1.0 - absorbed;
          }
          float veiled = exp(-near * 0.000085);
          vec3 cloud = light + color * through;
          color = mix(color, cloud, veiled * smoothstep(0.02, 0.1, ray.y));
        }
        gl_FragColor = vec4(color, 1.0);
      }
    `,
    { type: THREE.HalfFloatType, wrapS: THREE.RepeatWrapping },
  );
}

export function createSky(renderer: THREE.WebGLRenderer): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { map: { value: bakeSky(renderer) } },
    vertexShader: /* glsl */ `
      varying vec3 vRay;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vRay = world.xyz - cameraPosition;
        gl_Position = projectionMatrix * viewMatrix * world;
        // 常に一番奥に描く。反射カメラの傾いた far 面で空が欠けるのも防ぐ
        gl_Position.z = gl_Position.w * 0.99999;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      varying vec3 vRay;
      void main() {
        vec3 ray = normalize(vRay);
        float elevation = asin(clamp(ray.y, 0.0, 1.0));
        vec3 color = textureLod(map, vec2(atan(ray.z, ray.x) / 6.2831853, sqrt(elevation / 1.5707963)), 0.0).rgb;
        float toSun = dot(ray, ${sunGlsl});
        color += vec3(60.0, 48.0, 32.0) * smoothstep(0.99994, 0.99998, toSun);
        gl_FragColor = vec4(color, 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 16), material);
  sky.renderOrder = -1;
  return sky;
}
