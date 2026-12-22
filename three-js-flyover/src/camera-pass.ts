import * as THREE from "three";
import { FullScreenQuad, Pass } from "three/addons/postprocessing/Pass.js";
import { sunDirection } from "./atmosphere.ts";
import { type Terrain, WORLD_SIZE } from "./terrain.ts";

/** シャッターが開いている時間 (秒)。毎秒 24 コマの映画で一般的な 1/48 秒 */
export const SHUTTER = 1 / 48;

const vertexShader = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

const depthGlsl = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D tDepth;
  uniform vec2 range;
  /** カメラの正面方向に測った距離 */
  float distanceAt(vec2 uv) {
    return range.x * range.y / (range.y - (range.y - range.x) * texture2D(tDepth, uv).r);
  }
  // 画面上で細かく散らばる乱数。後のぼかしで消えやすい
  float dither(vec2 p) {
    return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
  }
`;

const occlusionShader = /* glsl */ `
  ${depthGlsl}
  uniform vec2 lens;
  void main() {
    // 両側の標本がずれると平面にも縞が出るので、画素の中心に揃える
    vec2 size = vec2(textureSize(tDepth, 0));
    vec2 center = (floor(vUv * size) + 0.5) / size;
    float z = distanceAt(center);
    if (z > 1600.0) { gl_FragColor = vec4(1.0); return; }
    float turn = dither(gl_FragCoord.xy) * 6.2832;
    float total = 0.0;
    // 小さな隙間と、木と木の間のような大きな窪みを別々に調べる
    for (int scale = 0; scale < 2; scale++) {
      float radius = scale == 0 ? clamp(z * 0.012, 0.12, 1.6) : clamp(z * 0.05, 0.5, 9.0);
      float sum = 0.0;
      for (int i = 0; i < 7; i++) {
        float reach = radius * (float(i) + 0.6) / 7.0;
        float angle = turn + float(i) * 2.4;
        vec2 offset = vec2(cos(angle), sin(angle)) * reach * lens / z * 0.5;
        offset = round(offset * size) / size;
        float a = distanceAt(center + offset);
        float b = distanceAt(center - offset);
        // 距離の逆数は平面上で直線的に変わるので、両側の平均との差が窪みの深さになる
        float hollow = ((1.0 / a + 1.0 / b) * 0.5 - 1.0 / z) * z * z;
        // ずっと手前にある無関係な物の影は拾わない
        float related = smoothstep(4.0 * radius, 1.5 * radius, z - min(a, b));
        sum += clamp(hollow / reach - 0.03, 0.0, 1.0) * related;
      }
      total += sum / 7.0 * (scale == 0 ? 0.6 : 1.0);
    }
    gl_FragColor = vec4(vec3(pow(clamp(1.0 - total, 0.0, 1.0), 1.5)), 1.0);
  }
`;

const mistShader = /* glsl */ `
  ${depthGlsl}
  uniform mat4 toWorld;
  uniform vec3 eye;
  uniform vec3 ahead;
  uniform float time;
  uniform float submerged;
  uniform sampler2D heightMap;
  uniform sampler2D sunMap;
  uniform sampler2D noiseMap;

  float density(vec3 p) {
    float ground = max(texture2D(heightMap, p.xz / ${WORLD_SIZE.toFixed(1)} + 0.5).r, 6.0);
    float above = p.y - ground;
    if (above < 0.0) return 0.0;
    vec2 flow = p.xz + time * vec2(1.6, 0.9);
    float broad = texture2D(noiseMap, flow / 1900.0 + p.y * 0.0004).b;
    float fine = texture2D(noiseMap, flow / 430.0 + vec2(p.y * 0.004, -p.y * 0.003) + time * 0.0007).b;
    float billow = smoothstep(0.40, 0.72, broad * 0.62 + fine * 0.38);
    // 谷底にたまる霧と、斜面にまとわりつく切れ切れの霧
    float pool = exp(-max(p.y - 20.0, 0.0) / 20.0);
    float cling = exp(-abs(above - 20.0) / 15.0) * smoothstep(0.52, 0.70, broad) * smoothstep(260.0, 120.0, p.y);
    return billow * (pool * 0.0046 + cling * 0.0085);
  }

  void main() {
    if (submerged > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
    vec4 target = toWorld * vec4(vUv * 2.0 - 1.0, 1.0, 1.0);
    vec3 ray = normalize(target.xyz / target.w - eye);
    float reach = min(distanceAt(vUv) / dot(ray, ahead), 3200.0);
    float toSun = max(dot(ray, vec3(${sunDirection.toArray().join(", ")})), 0.0);
    vec3 beam = vec3(1.25, 1.05, 0.82) * (0.62 + 1.6 * pow(toSun, 5.0));
    float jitter = dither(gl_FragCoord.xy);
    float through = 1.0;
    vec3 light = vec3(0.0);
    const int STEPS = 32;
    float before = 90.0;
    for (int i = 0; i < STEPS; i++) {
      if (before >= reach) break;
      float next = 90.0 + 3110.0 * pow((float(i) + 1.0) / float(STEPS), 1.7);
      float size = min(next, reach) - before;
      vec3 p = eye + ray * (before + size * jitter);
      float d = density(p) * smoothstep(90.0, 380.0, before);
      if (d > 0.00001) {
        // 山の影に入った霧は暗く、日の当たる霧だけが光る
        float lit = texture2D(sunMap, p.xz / ${WORLD_SIZE.toFixed(1)} + 0.5).r;
        float absorbed = 1.0 - exp(-d * size);
        light += through * absorbed * (vec3(0.30, 0.37, 0.46) + beam * lit * 0.62);
        through *= 1.0 - absorbed;
      }
      before = next;
    }
    gl_FragColor = vec4(light, through);
  }
`;

const combineShader = /* glsl */ `
  ${depthGlsl}
  uniform sampler2D tColor;
  uniform sampler2D tOcclusion;
  uniform sampler2D tMist;
  uniform vec2 texel;
  uniform float clear;
  void main() {
    float z = distanceAt(vUv);
    // 半分の解像度で求めた値を、奥行きの近い画素どうしでならして戻す
    float occlusion = 0.0;
    vec4 mist = vec4(0.0);
    float total = 0.0;
    for (int y = -1; y <= 2; y++) for (int x = -1; x <= 2; x++) {
      vec2 at = vUv + (vec2(x, y) - 0.5) * texel;
      float weight = 0.0001 + exp(-abs(distanceAt(at) - z) / (0.02 * z + 0.05));
      occlusion += texture2D(tOcclusion, at).r * weight;
      mist += texture2D(tMist, at) * weight;
      total += weight;
    }
    occlusion /= total;
    mist /= total;
    vec3 color = texture2D(tColor, vUv).rgb;
    // 遠くは空気の霞や水の濁りが乗っているので、陰影も弱まる
    occlusion = mix(1.0, occlusion, exp(-z / clear));
    // 光が回り込むぶん、陰は黒ではなく少し色づく
    color *= mix(vec3(0.16, 0.18, 0.19), vec3(1.0), occlusion);
    gl_FragColor = vec4(color * mist.a + mist.rgb, 1.0);
  }
`;

const blurShader = /* glsl */ `
  ${depthGlsl}
  uniform sampler2D tColor;
  uniform mat4 toWorld;
  uniform mat4 toPast;
  uniform vec3 bird;
  uniform vec3 birdShift;
  uniform vec3 birdRight;
  uniform vec3 birdUp;
  uniform float flap;
  uniform float aspect;

  float isBird(vec3 p) {
    return step(length(p - bird), 3.0);
  }
  vec3 worldAt(vec2 uv) {
    vec4 p = toWorld * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0);
    return p.xyz / p.w;
  }
  void main() {
    vec3 world = worldAt(vUv);
    float own = isBird(world);
    // 鳥は景色と別に動く。翼は外側ほど速い
    float side = dot(world - bird, birdRight);
    vec3 past = world - own * (birdShift + birdUp * abs(side) * flap);
    vec4 before = toPast * vec4(past, 1.0);
    vec2 motion = vUv - (before.xy / before.w * 0.5 + 0.5);
    float size = length(motion * vec2(aspect, 1.0));
    motion *= min(1.0, 0.045 / max(size, 0.00001));

    vec3 sum = texture2D(tColor, vUv).rgb;
    float total = 1.0;
    float jitter = dither(gl_FragCoord.xy) - 0.5;
    const int TAPS = 14;
    for (int i = 0; i < TAPS; i++) {
      vec2 at = vUv + motion * ((float(i) + 0.5 + jitter) / float(TAPS) - 0.5);
      if (at.x < 0.0 || at.x > 1.0 || at.y < 0.0 || at.y > 1.0) continue;
      // 景色のぶれに鳥の色を混ぜない
      float weight = own > 0.5 ? 1.0 : 1.0 - isBird(worldAt(at));
      sum += texture2D(tColor, at).rgb * weight;
      total += weight;
    }
    gl_FragColor = vec4(sum / total, 1.0);
  }
`;

export interface Motion {
  /** シャッターが開く前のカメラ */
  past: THREE.Camera;
  /** そのあいだに鳥が動いた量 */
  birdShift: THREE.Vector3;
  bird: THREE.Object3D;
  /** そのあいだに翼が振れた角度 */
  flap: number;
}

/** シーンを描き、奥行きを使って接地の陰影・谷の霧・動きのぶれを加える。 */
export class CameraPass extends Pass {
  submerged = false;
  time = 0;
  motion: Motion | null = null;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly quad = new FullScreenQuad();
  private readonly sceneTarget = new THREE.WebGLRenderTarget(1, 1, {
    type: THREE.HalfFloatType,
    samples: 4,
    depthTexture: new THREE.DepthTexture(1, 1, THREE.FloatType),
  });
  private readonly occlusionTarget = new THREE.WebGLRenderTarget(1, 1, { depthBuffer: false });
  private readonly mistTarget = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly combined = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false });
  private readonly shared;
  private readonly occlusion: THREE.ShaderMaterial;
  private readonly mist: THREE.ShaderMaterial;
  private readonly combine: THREE.ShaderMaterial;
  private readonly blur: THREE.ShaderMaterial;

  constructor(scene: THREE.Scene, camera: THREE.PerspectiveCamera, terrain: Terrain, noiseMap: THREE.Texture) {
    super();
    this.scene = scene;
    this.camera = camera;
    this.shared = {
      tDepth: { value: this.sceneTarget.depthTexture },
      range: { value: new THREE.Vector2(camera.near, camera.far) },
      toWorld: { value: new THREE.Matrix4() },
    };
    const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) =>
      new THREE.ShaderMaterial({ vertexShader, fragmentShader, depthTest: false, depthWrite: false, uniforms: { ...this.shared, ...uniforms } });
    this.occlusion = make(occlusionShader, { lens: { value: new THREE.Vector2() } });
    this.mist = make(mistShader, {
      eye: { value: camera.position },
      ahead: { value: new THREE.Vector3() },
      time: { value: 0 },
      submerged: { value: 0 },
      heightMap: { value: terrain.heightMap },
      sunMap: { value: terrain.sunMap },
      noiseMap: { value: noiseMap },
    });
    this.combine = make(combineShader, {
      tColor: { value: this.sceneTarget.texture },
      tOcclusion: { value: this.occlusionTarget.texture },
      tMist: { value: this.mistTarget.texture },
      texel: { value: new THREE.Vector2() },
      clear: { value: 0 },
    });
    this.blur = make(blurShader, {
      tColor: { value: this.combined.texture },
      toPast: { value: new THREE.Matrix4() },
      bird: { value: new THREE.Vector3() },
      birdShift: { value: new THREE.Vector3() },
      birdRight: { value: new THREE.Vector3() },
      birdUp: { value: new THREE.Vector3() },
      flap: { value: 0 },
      aspect: { value: camera.aspect },
    });
  }

  override setSize(width: number, height: number) {
    this.sceneTarget.setSize(width, height);
    this.combined.setSize(width, height);
    const half = [Math.ceil(width / 2), Math.ceil(height / 2)] as const;
    this.occlusionTarget.setSize(...half);
    this.mistTarget.setSize(...half);
    this.combine.uniforms.texel.value.set(1 / half[0], 1 / half[1]);
  }

  private draw(renderer: THREE.WebGLRenderer, material: THREE.ShaderMaterial, target: THREE.WebGLRenderTarget) {
    this.quad.material = material;
    renderer.setRenderTarget(target);
    this.quad.render(renderer);
  }

  override render(renderer: THREE.WebGLRenderer, writeBuffer: THREE.WebGLRenderTarget) {
    const { camera } = this;
    renderer.setRenderTarget(this.sceneTarget);
    renderer.clear();
    renderer.render(this.scene, camera);

    this.shared.toWorld.value.copy(camera.matrixWorld).multiply(camera.projectionMatrixInverse);
    const { elements } = camera.projectionMatrix;
    this.occlusion.uniforms.lens.value.set(elements[0], elements[5]);
    this.draw(renderer, this.occlusion, this.occlusionTarget);

    camera.getWorldDirection(this.mist.uniforms.ahead.value);
    this.mist.uniforms.time.value = this.time;
    this.mist.uniforms.submerged.value = this.submerged ? 1 : 0;
    this.draw(renderer, this.mist, this.mistTarget);
    this.combine.uniforms.clear.value = this.submerged ? 9 : 900;
    this.draw(renderer, this.combine, this.combined);

    if (this.motion) {
      const { past, bird, birdShift, flap } = this.motion;
      const { uniforms } = this.blur;
      uniforms.toPast.value.copy(camera.projectionMatrix).multiply(past.matrixWorldInverse);
      uniforms.birdShift.value.copy(birdShift);
      bird.matrixWorld.extractBasis(uniforms.birdRight.value, uniforms.birdUp.value, new THREE.Vector3());
      uniforms.birdRight.value.normalize();
      uniforms.birdUp.value.normalize();
      uniforms.bird.value.setFromMatrixPosition(bird.matrixWorld);
      uniforms.flap.value = flap;
    }
    this.draw(renderer, this.blur, writeBuffer);
  }
}
