import * as THREE from "three";

/** 画面いっぱいの板を 1 回描き、結果をテクスチャとして返す。 */
export function bake(
  renderer: THREE.WebGLRenderer,
  width: number,
  height: number,
  fragmentShader: string,
  options: THREE.RenderTargetOptions = {},
): THREE.Texture {
  const target = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, ...options });
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    vertexShader: "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }",
    fragmentShader,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  renderer.setRenderTarget(target);
  renderer.render(quad, new THREE.Camera());
  renderer.setRenderTarget(null);
  quad.geometry.dispose();
  material.dispose();
  return target.texture;
}
