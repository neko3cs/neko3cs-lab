import * as THREE from "three";
import { bake } from "./bake.ts";

// 端がつながる (period で繰り返す) ノイズ
const tileable = /* glsl */ `
  varying vec2 vUv;
  vec2 hash22(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.xx + q.yz) * q.zy);
  }
  float gradientNoise(vec2 p, float period) {
    vec2 i = floor(p);
    vec2 f = p - i;
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    float corner[4];
    for (int k = 0; k < 4; k++) {
      vec2 o = vec2(k & 1, k >> 1);
      float angle = hash22(mod(i + o, period)).x * 6.2832;
      corner[k] = dot(vec2(cos(angle), sin(angle)), f - o);
    }
    return mix(mix(corner[0], corner[1], u.x), mix(corner[2], corner[3], u.x), u.y);
  }
  float fbm(vec2 p, float period, int octaves) {
    float sum = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < octaves; i++) {
      sum += gradientNoise(p, period) * amplitude;
      p = p * 2.0 + 17.0;
      period *= 2.0;
      amplitude *= 0.5;
    }
    return sum;
  }
  /** 最も近い点と、2 番目に近い点までの距離。 */
  vec2 cells(vec2 p, float period) {
    vec2 i = floor(p);
    vec2 f = p - i;
    vec2 d = vec2(8.0);
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 o = vec2(x, y);
      float r = length(o + 0.15 + 0.7 * hash22(mod(i + o, period)) - f);
      if (r < d.x) d = vec2(r, d.x); else d.y = min(d.y, r);
    }
    return d;
  }
`;

const heights = {
  // 風化した岩肌。大きな割れ目と細かなざらつき
  rock: `
    vec2 warp = vec2(fbm(uv * 6.0, 6.0, 4), fbm(uv * 6.0 + 3.0, 6.0, 4)) * 0.25;
    float slabs = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 5; i++) {
      float n = float(4 << i);
      slabs += (1.0 - abs(gradientNoise((uv + warp / n * 4.0) * n, n)) * 2.0) * amplitude;
      amplitude *= 0.52;
    }
    vec2 c = cells((uv + warp * 0.35) * 5.0, 5.0);
    return slabs * 0.75 - 0.14 * smoothstep(0.07, 0.0, c.y - c.x) * smoothstep(-0.1, 0.25, fbm(uv * 4.0, 4.0, 3)) + 0.12 * fbm(uv * 64.0, 64.0, 3);`,
  // 落ち葉や下草が積もった地面
  soil: `
    float lumps = fbm(uv * 8.0, 8.0, 6);
    float litter = 0.0;
    for (int i = 0; i < 3; i++) {
      float n = 40.0 + 20.0 * float(i);
      vec2 p = uv * n;
      p += vec2(gradientNoise(uv * 16.0, 16.0), gradientNoise(uv * 16.0 + 9.0, 16.0)) * 3.0;
      litter = max(litter, 1.0 - cells(p, n).x * 1.6);
    }
    return 0.42 + lumps * 0.7 + litter * 0.25;`,
  // 大小の川原石
  gravel: `
    float stones = 0.0;
    for (int i = 0; i < 3; i++) {
      float n = 9.0 * pow(2.0, float(i));
      vec2 c = cells(uv * n + fbm(uv * 8.0, 8.0, 2) * 0.6, n);
      float pick = step(0.35, hash22(floor(uv * n)).y + float(i) * 0.35);
      stones = max(stones, pick * sqrt(smoothstep(0.02, 0.42, c.y - c.x)) * (1.0 - 0.27 * float(i)));
    }
    return stones * 0.85 + fbm(uv * 48.0, 48.0, 3) * 0.16;`,
  // さざ波
  ripples: `
    float n = fbm(uv * 5.0, 5.0, 6);
    float m = 1.0 - abs(gradientNoise(uv * 9.0 + n, 9.0)) * 2.0;
    return 0.5 + n * 0.75 + m * 0.10;`,
};

/** rg に法線、b に高さ、a に大きなむらを持つ、繰り返し可能な質感。 */
function surface(renderer: THREE.WebGLRenderer, height: string, relief: number): THREE.Texture {
  const texture = bake(
    renderer,
    1024,
    1024,
    `${tileable}
    float heightAt(vec2 uv) { ${height} }
    void main() {
      float e = 1.0 / 1024.0;
      float h = heightAt(vUv);
      vec2 slope = vec2(heightAt(vUv + vec2(e, 0.0)) - h, heightAt(vUv + vec2(0.0, e)) - h) * ${relief.toFixed(1)};
      vec3 normal = normalize(vec3(-slope, 1.0));
      gl_FragColor = vec4(normal.xy * 0.5 + 0.5, clamp(h, 0.0, 1.0), clamp(0.5 + fbm(vUv * 3.0, 3.0, 5) * 1.3, 0.0, 1.0));
    }`,
    { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter },
  );
  texture.anisotropy = 8;
  return texture;
}

export interface Surfaces {
  rock: THREE.Texture;
  soil: THREE.Texture;
  gravel: THREE.Texture;
  ripples: THREE.Texture;
}

export function createSurfaces(renderer: THREE.WebGLRenderer): Surfaces {
  return {
    rock: surface(renderer, heights.rock, 26),
    soil: surface(renderer, heights.soil, 16),
    gravel: surface(renderer, heights.gravel, 18),
    ripples: surface(renderer, heights.ripples, 14),
  };
}

export const surfaceGlsl = /* glsl */ `
  /** 2 つの縮尺を重ね、繰り返し模様を目立たなくする。xy: 法線の傾き, z: 高さ, w: むら */
  vec4 detail(sampler2D map, vec2 p, float size) {
    vec4 a = texture2D(map, p / size);
    vec4 b = texture2D(map, mat2(0.8, 0.6, -0.6, 0.8) * p / (size * 7.3));
    return vec4((a.xy + b.xy) * 2.0 - 2.0, mix(a.z, b.z, 0.4), b.w);
  }
  /** 3 方向から投影し、急斜面でも伸びない岩肌を作る。xyz: 法線のずれ, w: 高さ */
  vec4 rockDetail(sampler2D map, vec3 p, vec3 normal, float size) {
    vec3 w = pow(abs(normal), vec3(4.0));
    w /= w.x + w.y + w.z;
    vec4 x = detail(map, p.zy, size);
    vec4 y = detail(map, p.xz, size);
    vec4 z = detail(map, p.xy, size);
    vec3 bend = vec3(0.0, x.y, x.x) * w.x + vec3(y.x, 0.0, y.y) * w.y + vec3(z.x, z.y, 0.0) * w.z;
    return vec4(bend, x.z * w.x + y.z * w.y + z.z * w.z);
  }
`;
