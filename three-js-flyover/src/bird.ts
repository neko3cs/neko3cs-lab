import * as THREE from "three";
import type { BirdState } from "./director.ts";
import { createCaughtFish } from "./fish.ts";
import { featherGeometry, featherMaterial, innerWing, outerWing, tailFan } from "./feathers.ts";

function wing(side: number, material: THREE.Material) {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.14, 0.08, 0);
  const elbow = new THREE.Group();
  elbow.position.x = side * 0.85;
  shoulder.add(new THREE.Mesh(featherGeometry(innerWing, side), material), elbow);
  elbow.add(new THREE.Mesh(featherGeometry(outerWing, side), material));
  return { side, shoulder, elbow };
}

function ellipsoid(x: number, y: number, z: number, material: THREE.Material) {
  return new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(x, y, z), material);
}

/** 白鷺。 */
export function createBird() {
  const white = new THREE.MeshLambertMaterial({ color: 0xe9ebee, emissive: 0x2a2e35, side: THREE.DoubleSide });
  const yellow = new THREE.MeshLambertMaterial({ color: 0xc79a30 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1b1a18 });

  const bird = new THREE.Group();
  const body = ellipsoid(0.2, 0.18, 0.55, white);

  const neck = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.02, 0.4),
        new THREE.Vector3(0, -0.04, 0.65),
        new THREE.Vector3(0, 0.12, 0.82),
        new THREE.Vector3(0, 0.18, 1.02),
      ]),
      20,
      0.065,
      8,
    ),
    white,
  );
  const head = ellipsoid(0.085, 0.085, 0.13, white);
  head.position.set(0, 0.19, 1.07);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.34, 8).rotateX(Math.PI / 2), yellow);
  beak.position.set(0, 0.17, 1.33);

  const feathers = featherMaterial();
  const tail = new THREE.Mesh(featherGeometry(tailFan), feathers);

  for (const x of [-0.06, 0.06]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.85, 6).rotateX(Math.PI / 2), dark);
    leg.position.set(x, -0.1, -0.85);
    bird.add(leg);
  }

  const wings = [wing(1, feathers), wing(-1, feathers)];
  bird.add(body, neck, head, beak, tail, ...wings.map((w) => w.shoulder));
  bird.scale.setScalar(1.5);

  // 捕まえた魚はくちばしにくわえて運ぶ
  const catchOfTheDay = createCaughtFish();
  catchOfTheDay.position.set(0, 0.15, 1.45);
  bird.add(catchOfTheDay);

  const forward = new THREE.Vector3();
  const target = new THREE.Vector3();

  return {
    object: bird,
    update({ position, velocity, tuck, effort }: BirdState, seconds: number, hasFish: boolean) {
      const phase = seconds * Math.PI * 2 * 1.4;
      for (const { side, shoulder, elbow } of wings) {
        const flap = effort * (1 - tuck);
        shoulder.rotation.set(0, side * tuck * 1.15, side * (0.1 * (1 - tuck) + 0.55 * flap * Math.sin(phase)));
        elbow.rotation.set(0, side * tuck * 0.75, side * (-0.05 * (1 - tuck) + 0.5 * flap * Math.sin(phase - 1.1)));
      }
      bird.position.copy(position);
      bird.position.y -= 0.12 * effort * Math.sin(phase);
      forward.copy(velocity).normalize();
      // 水平飛行では少し頭を下げて、翼の上面を見せる
      forward.y -= 0.16 * (1 - Math.abs(forward.y));
      bird.lookAt(target.copy(bird.position).add(forward));
      bird.rotateZ(0.12 * Math.sin(seconds * 0.23 + 1.3) * (1 - tuck));
      catchOfTheDay.visible = hasFish;
    },
  };
}
