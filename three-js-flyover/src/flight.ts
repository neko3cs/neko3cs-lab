import * as THREE from "three";
import { type Terrain, valleyRadius } from "./terrain.ts";

const SPEED = 55; // m/s

/** 谷に沿って一周するカメラ経路。 */
export function createFlight(terrain: Terrain) {
  const points = Array.from({ length: 48 }, (_, i) => {
    const angle = (i / 48) * Math.PI * 2;
    const radius = valleyRadius(angle);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    return new THREE.Vector3(x, terrain.heightAt(x, z) + 105 + 45 * Math.sin(angle * 4), z);
  });
  const path = new THREE.CatmullRomCurve3(points, true);
  const length = path.getLength();
  const target = new THREE.Vector3();

  return (camera: THREE.Camera, seconds: number) => {
    const u = ((seconds * SPEED) / length) % 1;
    path.getPointAt(u, camera.position);
    path.getPointAt((u + 180 / length) % 1, target);
    target.y -= 25;
    camera.lookAt(target);
  };
}
