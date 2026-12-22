import * as THREE from "three";

export const sunDirection = new THREE.Vector3(-0.75, 0.42, -0.5).normalize();

const WATER_LEVEL_GLSL = "6.0"; // terrain.ts の WATER_LEVEL と揃える

/** 経過秒。雲と波の動きで共有する。 */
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

// 画面に直接描くときと反射用テクスチャに描くときで出力の色空間が違うため、一度リニアに戻してから変換する
const toOutput = /* glsl */ `
  vec3 displayToOutput(vec3 color) {
    vec3 linear = mix(pow((color + 0.055) / 1.055, vec3(2.4)), color / 12.92, vec3(lessThanEqual(color, vec3(0.04045))));
    return linearToOutputTexel(vec4(linear, 1.0)).rgb;
  }
`;

// 空と霧で同じ色の式を使い、遠景が地平線に溶けるようにする。色は画面出力 (sRGB) の値。
const hazeColor = /* glsl */ `
  vec3 hazeColor(vec3 ray) {
    float toSun = max(dot(ray, vec3(${sunDirection.toArray().join(", ")})), 0.0);
    vec3 cool = vec3(0.60, 0.70, 0.82);
    vec3 warm = vec3(0.96, 0.87, 0.72);
    return mix(cool, warm, pow(toSun, 3.0));
  }
`;

/** three.js 標準の霧を、低い場所ほど濃い霧に置き換える。マテリアル生成前に呼ぶこと。 */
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
      ${toOutput}
    #endif
  `;
  THREE.ShaderChunk.fog_fragment = /* glsl */ `
    #ifdef USE_FOG
      vec3 fogRay = vFogWorld - cameraPosition;
      float fogDistance = length(fogRay);
      float falloff = 1.0 / 38.0;
      float rise = fogRay.y * falloff;
      // 視線に沿って「高さで指数減衰する密度」を積分する
      float integral = abs(rise) > 0.001 ? (1.0 - exp(-rise)) / rise : 1.0;
      float mist = 0.0017 * exp(-max(cameraPosition.y - 20.0, 0.0) * falloff) * integral * fogDistance;
      float haze = 0.000055 * fogDistance;
      float fogAmount = 1.0 - exp(-(mist + haze));
      if (cameraPosition.y < ${WATER_LEVEL_GLSL} && vFogWorld.y < ${WATER_LEVEL_GLSL} + 0.5) {
        // 水は赤い光から先に吸収する
        gl_FragColor.rgb *= exp(-fogDistance * vec3(0.030, 0.010, 0.008));
        vec3 murk = displayToOutput(vec3(0.03, 0.27, 0.33));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, murk, 1.0 - exp(-fogDistance * 0.018));
      } else {
        gl_FragColor.rgb = mix(gl_FragColor.rgb, displayToOutput(hazeColor(fogRay / fogDistance)), fogAmount);
      }
    #endif
  `;
}

export function createSky(): THREE.Mesh {
  const material = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { time },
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
      uniform float time;
      varying vec3 vRay;
      ${hazeColor}
      ${toOutput}
      ${noiseGlsl}

      float cloudDensity(vec2 p) {
        float sum = 0.0;
        float amplitude = 0.5;
        for (int i = 0; i < 6; i++) {
          sum += valueNoise(p) * amplitude;
          p = mat2(1.6, -1.2, 1.2, 1.6) * p;
          amplitude *= 0.5;
        }
        return smoothstep(0.46, 0.76, sum);
      }

      void main() {
        vec3 ray = normalize(vRay);
        vec3 zenith = vec3(0.34, 0.52, 0.74);
        vec3 color = mix(hazeColor(ray), zenith, smoothstep(0.0, 0.45, ray.y));
        float toSun = max(dot(ray, vec3(${sunDirection.toArray().join(", ")})), 0.0);
        color += vec3(1.0, 0.85, 0.6) * (pow(toSun, 600.0) + 0.18 * pow(toSun, 12.0));

        if (ray.y > 0.015) {
          // 高さ 1400 m の平面と視線の交点にある雲を描く
          vec2 p = (cameraPosition.xz + ray.xz * (1400.0 - cameraPosition.y) / ray.y) / 1100.0 + vec2(0.012, 0.004) * time;
          float density = cloudDensity(p);
          // 太陽側の雲が薄い場所ほど明るくして、厚みがあるように見せる
          float shade = cloudDensity(p + vec2(${sunDirection.x}, ${sunDirection.z}) * 0.22);
          vec3 cloud = mix(vec3(0.66, 0.70, 0.77), vec3(1.0, 0.95, 0.87), clamp(0.75 - (shade - density) * 1.4, 0.0, 1.0));
          color = mix(color, cloud, density * 0.92 * smoothstep(0.015, 0.16, ray.y));
        }
        gl_FragColor = vec4(displayToOutput(color), 1.0);
      }
    `,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 16), material);
  sky.renderOrder = -1;
  return sky;
}
