import * as THREE from "three";
import { loft } from "./loft.ts";

/** 頭が +z を向く、長さ約 1 の魚。 */
function fishGeometry(): THREE.BufferGeometry {
  const body = loft(
    [
      [-0.46, 0, 0.008, 0.035],
      [-0.34, 0, 0.018, 0.045],
      [-0.12, 0, 0.055, 0.1],
      [0.12, 0, 0.08, 0.135],
      [0.32, 0, 0.068, 0.11],
      [0.45, -0.005, 0.038, 0.062],
      [0.5, -0.01, 0.012, 0.018],
    ],
    22,
    12,
  ).toNonIndexed();
  const back = new THREE.Color(0.045, 0.062, 0.050);
  const flank = new THREE.Color(0.34, 0.38, 0.36);
  const belly = new THREE.Color(0.62, 0.64, 0.60);
  const fin = new THREE.Color(0.10, 0.11, 0.08);
  const color = new THREE.Color();
  const colors: number[] = [];
  const position = body.getAttribute("position");
  for (let k = 0; k < position.count; k++) {
    const y = position.getY(k);
    color.copy(belly).lerp(flank, THREE.MathUtils.smoothstep(y, -0.09, -0.02)).lerp(back, THREE.MathUtils.smoothstep(y, 0.015, 0.075));
    colors.push(color.r, color.g, color.b);
  }

  // ひれは薄い板。[y, z] を 3 点ずつ並べる
  const fins = [
    [0.02, -0.44], [0.17, -0.7], [0.03, -0.58],
    [-0.02, -0.44], [-0.03, -0.58], [-0.17, -0.7],
    [0.03, -0.58], [-0.03, -0.58], [0, -0.44],
    [0.125, 0.12], [0.215, -0.04], [0.095, -0.12],
    [-0.09, -0.1], [-0.16, -0.22], [-0.055, -0.24],
  ].flatMap(([y, z]) => [0, y, z]);
  // 胸びれは左右に開く
  for (const side of [1, -1]) fins.push(side * 0.07, -0.04, 0.26, side * 0.15, -0.1, 0.1, side * 0.07, -0.08, 0.18);
  for (let k = 0; k < fins.length; k += 3) colors.push(fin.r, fin.g, fin.b);

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute([...position.array, ...fins], 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute([...body.getAttribute("normal").array, ...fins.map((_, i) => (i % 3 === 0 ? 0.6 : i % 3 === 1 ? 0.8 : 0))], 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  return geometry;
}

/** swimSource は、尾の位相・振りの大きさ・体の曲がりを持つ vec3 の宣言。 */
function fishMaterial(swimSource: string): THREE.MeshPhongMaterial {
  const material = new THREE.MeshPhongMaterial({ vertexColors: true, side: THREE.DoubleSide, specular: 0x5a6f6c, shininess: 55 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.swim = material.userData.swim;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>
        ${swimSource}
        // 頭はほとんど動かさず、尾に近いほど大きく振れる波を後ろへ送る
        float swimBend(float z) {
          float k = (0.5 - z) / 1.2;
          return swim.y * (0.012 + 0.15 * k * k) * sin(swim.x - k * 5.6) + swim.z * (z - 0.15) * (z - 0.15);
        }`)
      .replace("#include <beginnormal_vertex>", `#include <beginnormal_vertex>
        float swimSlope = (swimBend(position.z + 0.02) - swimBend(position.z - 0.02)) / 0.04;
        objectNormal = normalize(vec3(objectNormal.x, objectNormal.y, objectNormal.z - swimSlope * objectNormal.x));`)
      .replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.x += swimBend(position.z);");
  };
  return material;
}

/** くちばしにくわえられ、ときどき暴れる魚。 */
export function createCaughtFish() {
  const material = fishMaterial("uniform vec3 swim;");
  const swim = new THREE.Vector3();
  material.userData.swim = { value: swim };
  const object = new THREE.Mesh(fishGeometry().scale(0.42, 0.42, 0.42), material);
  object.rotation.y = Math.PI / 2;
  return {
    object,
    update(seconds: number) {
      const struggle = 0.15 + 0.85 * THREE.MathUtils.smoothstep(Math.sin(seconds * 2.1), 0.2, 0.9);
      swim.set(seconds * 24, struggle * 0.9, 0.12 * Math.sin(seconds * 5));
      object.rotation.z = 0.18 * struggle * Math.sin(seconds * 13);
    },
  };
}

const PER_SCHOOL = 120;
const STEP = 1 / 30;

const random = (i: number, n: number) => {
  const v = Math.sin(i * 127.1 + n * 311.7) * 43758.5453;
  return v - Math.floor(v);
};

interface Fish {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  /** 尾の位相 */
  phase: number;
  /** 尾の振りの大きさ */
  thrust: number;
  /** 旋回による体の曲がり */
  bend: number;
  /** 驚いて急加速している度合い */
  alarm: number;
  cruise: number;
  size: number;
}

/** 鳥と群れが出会う時刻と場所。 */
export interface Encounter {
  time: number;
  at: THREE.Vector3;
}

/**
 * 仲間と向きや間隔を合わせて泳ぐ群れ。鳥が近づくと身をひるがえして逃げる。
 * begin から固定の刻みで計算するので、同じ時刻なら必ず同じ動きになる。
 */
export function createSchools(encounters: Encounter[], begin: number, birdAt: (t: number, out: THREE.Vector3) => THREE.Vector3) {
  const count = encounters.length * PER_SCHOOL;
  const geometry = fishGeometry();
  const swim = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
  geometry.setAttribute("swim", swim);
  const mesh = new THREE.InstancedMesh(geometry, fishMaterial("attribute vec3 swim;"), count);
  mesh.frustumCulled = false;

  let schools: Fish[][] = [];
  let clock = 0;
  const goal = new THREE.Vector3();
  /** 群れが目指す点。淵の中を回遊しながら、鳥が通る時刻に、その場所へ来る。 */
  function goalAt(school: number, t: number, out: THREE.Vector3) {
    const { time, at } = encounters[school];
    // 群れは目標を少し遅れて追うので、そのぶん先を行かせる
    const lap = (t - time + 4.2) * 0.14;
    const turn = school % 2 === 0 ? 1 : -1;
    return out.set(Math.sin(lap) * 5 * turn, Math.sin(lap * 1.7) * 0.9, (1 - Math.cos(lap)) * 5).add(at);
  }
  function reset() {
    clock = begin;
    schools = encounters.map((_, s) =>
      Array.from({ length: PER_SCHOOL }, (_, n) => {
        const i = s * PER_SCHOOL + n;
        const heading = (s % 2 === 0 ? 0 : Math.PI) + (random(i, 1) - 0.5) * 0.6;
        const cruise = 1.1 + 0.5 * random(i, 2);
        return {
          position: new THREE.Vector3((random(i, 3) - 0.5) * 9, (random(i, 4) - 0.5) * 3.5, (random(i, 5) - 0.5) * 9).add(goalAt(s, begin, goal)),
          velocity: new THREE.Vector3(Math.cos(heading) * cruise, 0, Math.sin(heading) * cruise),
          phase: random(i, 6) * 6.28,
          thrust: 0.5,
          bend: 0,
          alarm: 0,
          cruise,
          size: 0.42 + 0.4 * random(i, 7) ** 1.5,
        };
      }),
    );
  }
  reset();

  const bird = new THREE.Vector3();
  const steer = new THREE.Vector3();
  const mean = new THREE.Vector3();
  const flow = new THREE.Vector3();
  const offset = new THREE.Vector3();
  const heading = new THREE.Vector3();

  function advance() {
    clock += STEP;
    birdAt(clock, bird);
    schools.forEach((school, s) => {
      goalAt(s, clock, goal);
      school.forEach((fish, i) => {
        steer.set(0, 0, 0);
        mean.set(0, 0, 0);
        flow.set(0, 0, 0);
        let neighbours = 0;
        school.forEach((other, j) => {
          if (i === j) return;
          offset.subVectors(other.position, fish.position);
          const distance = offset.length();
          if (distance > 2.6) return;
          neighbours++;
          mean.add(offset);
          flow.add(other.velocity);
          if (distance < 0.85) steer.addScaledVector(offset, (-3.2 * (0.85 - distance)) / Math.max(distance, 0.05));
        });
        if (neighbours > 0) {
          steer.addScaledVector(mean, 0.45 / neighbours);
          steer.addScaledVector(flow.divideScalar(neighbours).sub(fish.velocity), 1.1);
        }
        offset.subVectors(goal, fish.position);
        const lag = offset.length();
        steer.addScaledVector(offset, 0.28 + 0.12 * THREE.MathUtils.smoothstep(lag, 4, 10));
        // 1 匹ごとの気まぐれ
        steer.x += 0.5 * Math.sin(clock * (0.7 + 0.6 * random(i, 8)) + i);
        steer.z += 0.5 * Math.cos(clock * (0.6 + 0.7 * random(i, 9)) + i * 1.7);

        offset.subVectors(fish.position, bird);
        const near = offset.length();
        const threat = Math.max(0, 1 - near / 4.2);
        if (threat > 0) {
          steer.addScaledVector(offset.normalize(), 34 * threat);
          fish.alarm = Math.max(fish.alarm, Math.min(1, threat * 2.2));
        }
        fish.alarm *= 0.965;

        // 向きを変える速さには限りがある。上下へは傾きすぎない
        const speed = fish.velocity.length();
        heading.copy(fish.velocity).divideScalar(speed);
        const before = Math.atan2(fish.velocity.x, fish.velocity.z);
        const limit = 3.5 + 26 * fish.alarm;
        fish.velocity.addScaledVector(steer.clampLength(0, limit), STEP);
        fish.velocity.y = THREE.MathUtils.clamp(fish.velocity.y, -0.35 * speed, 0.35 * speed) * 0.97;
        // 群れから遅れたら急ぐ
        const wanted = fish.cruise + 4.6 * fish.alarm + THREE.MathUtils.clamp((lag - 3) * 0.3, 0, 2);
        const next = THREE.MathUtils.lerp(speed, wanted, wanted > speed ? 0.3 : 0.05);
        if (fish.velocity.lengthSq() < 1e-6) fish.velocity.copy(heading);
        fish.velocity.setLength(next);
        fish.position.addScaledVector(fish.velocity, STEP);

        const turn = Math.atan2(fish.velocity.x, fish.velocity.z) - before;
        const rate = Math.atan2(Math.sin(turn), Math.cos(turn)) / STEP;
        fish.bend = THREE.MathUtils.lerp(fish.bend, THREE.MathUtils.clamp(rate * 0.09, -0.5, 0.5), 0.25);
        // 速く泳ぐほど尾を速く大きく振る。減速中は惰性で滑る
        const pushing = THREE.MathUtils.clamp(0.45 + 0.35 * fish.alarm + (wanted - speed) * 0.3, 0.12, 1);
        fish.thrust = THREE.MathUtils.lerp(fish.thrust, pushing, 0.15);
        fish.phase += (4.5 + 5.2 * next) * (0.4 + 0.6 * fish.thrust) * STEP;
      });
    });
  }

  const dummy = new THREE.Object3D();
  dummy.rotation.order = "YXZ";
  return {
    object: mesh,
    update(t: number) {
      if (t < clock - STEP) reset();
      while (clock < t) advance();
      // 刻みの途中の時刻は、直前の状態へ少し戻して描く
      const back = Math.max(0, clock - t);
      schools.forEach((school, s) =>
        school.forEach((fish, n) => {
          const i = s * PER_SCHOOL + n;
          const { velocity } = fish;
          dummy.position.copy(fish.position).addScaledVector(velocity, -back);
          dummy.rotation.set(
            -Math.atan2(velocity.y, Math.hypot(velocity.x, velocity.z)),
            Math.atan2(velocity.x, velocity.z),
            -fish.bend * 0.5,
          );
          dummy.scale.setScalar(fish.size);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
          swim.setXYZ(i, fish.phase, fish.thrust, fish.bend);
        }),
      );
      mesh.instanceMatrix.needsUpdate = swim.needsUpdate = true;
    },
  };
}
