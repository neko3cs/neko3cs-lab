import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";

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
    void main() {
      // 水中では画面をゆらす
      vec2 wobble = vec2(sin(vUv.y * 23.0 + time * 2.1), cos(vUv.x * 19.0 + time * 1.7)) * 0.0028 * submerged;
      vec3 color = texture2D(tDiffuse, vUv + wobble).rgb;
      float luma = dot(color, vec3(0.299, 0.587, 0.114));
      color = mix(vec3(luma), color, 0.94);
      color = mix(color, color * color * (3.0 - 2.0 * color), 0.28);
      // 影は青く、明部は暖かくする
      color *= mix(vec3(0.94, 0.99, 1.07), vec3(1.05, 1.0, 0.93), smoothstep(0.15, 0.75, luma));
      vec2 fromCenter = vUv - 0.5;
      color *= 1.0 - 0.45 * dot(fromCenter, fromCenter);
      gl_FragColor = vec4(color * fade, 1.0);
    }
  `,
};

export function createPost(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera) {
  const target = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, target);
  composer.addPass(new RenderPass(scene, camera));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(1, 1), 0.22, 0.5, 0.9));
  composer.addPass(new OutputPass());
  const grading = new ShaderPass(grade);
  composer.addPass(grading);

  function resize(width: number, height: number) {
    composer.setPixelRatio(renderer.getPixelRatio());
    composer.setSize(width, height);
  }
  return {
    render(submerged: boolean, seconds: number, fade: number) {
      grading.uniforms.fade.value = fade;
      grading.uniforms.submerged.value = submerged ? 1 : 0;
      grading.uniforms.time.value = seconds;
      composer.render();
    },
    resize,
  };
}
