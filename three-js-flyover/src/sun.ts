import * as THREE from "three";
import { sunDirection } from "./atmosphere.ts";

const EXTENT = 650;
const MAP_SIZE = 4096;

/** 太陽光。影の解像度を保つため、影を計算する範囲をカメラの前方に追従させる。 */
export function createSun() {
  const light = new THREE.DirectionalLight(0xffd9a8, 7.5);
  light.castShadow = true;
  light.shadow.mapSize.set(MAP_SIZE, MAP_SIZE);
  Object.assign(light.shadow.camera, { left: -EXTENT, right: EXTENT, top: EXTENT, bottom: -EXTENT, near: 100, far: 3600 });
  light.shadow.camera.updateProjectionMatrix();
  light.shadow.bias = -0.0002;
  light.shadow.normalBias = 1.2;

  // 影の画素単位で移動させ、輪郭がちらつかないようにする
  const toLight = new THREE.Matrix4().lookAt(sunDirection, new THREE.Vector3(), THREE.Object3D.DEFAULT_UP);
  const fromLight = toLight.clone().invert();
  const texel = (EXTENT * 2) / MAP_SIZE;
  const forward = new THREE.Vector3();
  const center = new THREE.Vector3();

  return {
    objects: [light, light.target],
    follow(camera: THREE.Camera) {
      camera.getWorldDirection(forward).setY(0).normalize();
      center.copy(camera.position).addScaledVector(forward, EXTENT * 0.75).setY(60);
      center.applyMatrix4(fromLight);
      center.x = Math.round(center.x / texel) * texel;
      center.y = Math.round(center.y / texel) * texel;
      center.applyMatrix4(toLight);
      light.target.position.copy(center);
      light.position.copy(center).addScaledVector(sunDirection, 1800);
    },
  };
}
