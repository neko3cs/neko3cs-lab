import * as THREE from "three";
import { smoothstep } from "./noise.ts";
import { TEMPLE, type Terrain, valleyRadius } from "./terrain.ts";

const SPEED = 55; // m/s

/** 谷に沿って一周するカメラ経路。 */
export function createFlight(terrain: Terrain) {
  const points = Array.from({ length: 48 }, (_, i) => {
    const angle = (i / 48) * Math.PI * 2;
    const radius = valleyRadius(angle);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    return new THREE.Vector3(x, terrain.heightAt(x, z) + 85 + 35 * Math.sin(angle * 4), z);
  });
  const path = new THREE.CatmullRomCurve3(points, true);
  const length = path.getLength();
  const target = new THREE.Vector3();
  const temple = new THREE.Vector3(TEMPLE.x, TEMPLE.height + 12, TEMPLE.z);
  const gaze = new THREE.Vector3();
  const toTemple = new THREE.Vector3();

  return (camera: THREE.Camera, seconds: number) => {
    const u = ((seconds * SPEED) / length) % 1;
    path.getPointAt(u, camera.position);
    path.getPointAt((u + 180 / length) % 1, target);
    target.y -= 25;
    // 寺に近づくあいだは視線を寄せ、真横に来る前に進行方向へ戻す
    gaze.copy(target).sub(camera.position).normalize();
    toTemple.copy(temple).sub(camera.position);
    const distance = toTemple.length();
    const ahead = smoothstep(0.35, 0.8, gaze.dot(toTemple.normalize()));
    gaze.lerp(toTemple, 0.8 * ahead * smoothstep(750, 450, distance)).normalize();
    camera.lookAt(target.copy(camera.position).add(gaze));
  };
}
