import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { CameraPass, type Motion } from "./camera-pass.ts";
import type { Terrain } from "./terrain.ts";

/** 画面出力後の色調整。彩度とコントラストを整え、周辺を少し落とす。 */
const grade = {
  uniforms: { tDiffuse: { value: null }, submerged: { value: 0 }, time: { value: 0 }, fade: { value: 1 } },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = vec4(position.xy, 0.0, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float submerged;
    uniform float time;
    uniform float fade;
    varying vec2 vUv;
    float hash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }
    void main() {
      // 水中では画面をゆらす
      vec2 wobble = vec2(sin(vUv.y * 23.0 + time * 2.1), cos(vUv.x * 19.0 + time * 1.7)) * 0.0018 * submerged;
      vec2 fromCenter = vUv - 0.5;
      // レンズの色収差。画面の端ほど赤と青がずれる
      vec2 fringe = fromCenter * dot(fromCenter, fromCenter) * 0.0035;
      vec2 at = vUv + wobble;
      vec3 color = vec3(texture2D(tDiffuse, at + fringe).r, texture2D(tDiffuse, at).g, texture2D(tDiffuse, at - fringe).b);
      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      color = mix(vec3(luma), color, 1.16);
      // 水中は濁りで明暗が狭まるので、広げ直す
      color = mix(color, max(color - 0.15, 0.0) * 1.5, submerged);
      // 浮いた黒を締めてから、中間の明暗を強める
      color = max(color - 0.03, 0.0) / 0.97;
      color = mix(color, color * color * (3.0 - 2.0 * color), 0.6);
      // 影は青く、明部は暖かくする
      color *= mix(vec3(0.97, 1.0, 1.04), vec3(1.03, 1.0, 0.96), smoothstep(0.15, 0.75, luma));
      color *= 1.0 - 0.5 * dot(fromCenter, fromCenter);
      // 撮像素子のざらつき。暗い所ほど目立つ
      float grain = hash(gl_FragCoord.xy + fract(time) * 97.0) - 0.5;
      color += grain * mix(0.035, 0.012, luma);
      gl_FragColor = vec4(color * fade, 1.0);
    }
  `,
};

export function createPost(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  terrain: Terrain,
  noiseMap: THREE.Texture,
) {
  const composer = new EffectComposer(renderer);
  const shot = new CameraPass(scene, camera, terrain, noiseMap);
  composer.addPass(shot);
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.16, 0.6, 1.6));
  composer.addPass(new OutputPass());
  const grading = new ShaderPass(grade);
  composer.addPass(grading);

  function resize(width: number, height: number) {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
  }
  return {
    render(submerged: boolean, seconds: number, fade: number, motion: Motion) {
      shot.submerged = submerged;
      shot.time = seconds;
      shot.motion = motion;
      grading.uniforms.fade.value = fade;
      grading.uniforms.submerged.value = submerged ? 1 : 0;
      grading.uniforms.time.value = seconds;
      composer.render();
    },
    resize,
  };
}
