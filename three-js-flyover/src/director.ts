import * as THREE from "three";
import { smoothstep } from "./noise.ts";
import { DIVE_ANGLE, riverPoint, TEMPLE, type Terrain, valleyRadius, WATER_LEVEL } from "./terrain.ts";

const CRUISE = 55; // m/s
const DIVING = 17;

/** 単調 3 次補間。キーの間で行き過ぎずに滑らかにつなぐ。 */
function track(keys: [number, number][]): (t: number) => number {
  const slopes = keys.slice(1).map(([t, v], i) => (v - keys[i][1]) / (t - keys[i][0]));
  const tangents = keys.map((_, i) => {
    const before = slopes[i - 1] ?? 0;
    const after = slopes[i] ?? 0;
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    let i = 0;
    while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    const h = t1 - t0;
    const u = Math.min(1, (t - t0) / h);
    return (
      v0 * (1 + 2 * u) * (1 - u) ** 2 +
      tangents[i] * h * u * (1 - u) ** 2 +
      v1 * u * u * (3 - 2 * u) +
      tangents[i + 1] * h * u * u * (u - 1)
    );
  };
}

/** 映像 1 周の秒数。 */
export const LOOP = 30;
/** 急降下を始める時刻。 */
const DIVE_START = 6;

/** 時刻は急降下の開始を 0 とした秒数。 */
export const DIVE = { enter: 4, catch: 10, exit: 15 };

// 水面からの高さ (m)
const cameraDepth = track([[0, 48], [2, 24], [3.6, 9], [4.8, 0], [6.2, -6.5], [9, -8], [12.8, -6.5], [14.4, -2], [15.3, 1.5], [17.5, 13], [20, 32], [23, 70]]);
const birdDepth = track([[0, 44], [2, 24], [3, 13], [4, 0], [5, -8], [7, -10.5], [10, -10], [12, -9], [14, -5], [15, 0], [16.2, 7], [19, 27], [23, 66]]);

export interface BirdState {
  position: THREE.Vector3;
  velocity: THREE.Vector3;
  /** 1 で翼を畳みきる */
  tuck: number;
  /** 羽ばたきの大きさ */
  effort: number;
  /** 羽ばたきの位相 (周) */
  beat: number;
}

export function createDirector(terrain: Terrain) {
  const points = Array.from({ length: 48 }, (_, i) => {
    const angle = (i / 48) * Math.PI * 2;
    const radius = valleyRadius(angle);
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    return new THREE.Vector3(x, terrain.heightAt(x, z) + 85 + 35 * Math.sin(angle * 4), z);
  });
  const path = new THREE.CatmullRomCurve3(points, true);
  const length = path.getLength();

  // 淵の手前で急降下が始まるように、経路上の距離から出発地点を決める
  let diveDistance = 0;
  const probe = new THREE.Vector3();
  for (; diveDistance < length; diveDistance += 5) {
    path.getPointAt(diveDistance / length, probe);
    if (Math.atan2(probe.z, probe.x) >= DIVE_ANGLE) break;
  }
  const start = DIVE_START;

  const speed = (t: number) =>
    THREE.MathUtils.lerp(CRUISE, DIVING, smoothstep(1, 5, t - start) * smoothstep(23, 16, t - start));
  const step = 1 / 30;
  const distances = [diveDistance - 140 - CRUISE * start];
  for (let i = 1; i <= (LOOP + 2) / step; i++) {
    distances.push(distances[i - 1] + speed(i * step) * step);
  }

  // 羽ばたきの速さ (回/秒)。水中では水の重さで遅く、浮上した直後は速い
  const beats = [0];
  for (let i = 1; i <= (LOOP + 2) / step; i++) {
    const d = i * step - start;
    const underwater = smoothstep(3.6, 4.6, d) * smoothstep(15.2, 14.2, d);
    const climbing = smoothstep(14.4, 15.4, d) * smoothstep(22, 18, d);
    beats.push(beats[i - 1] + (1.75 - 1.05 * underwater + 0.65 * climbing) * step);
  }

  function sample(table: number[], t: number): number {
    const i = Math.max(0, Math.min(table.length - 2, Math.floor(t / step)));
    return table[i] + (table[i + 1] - table[i]) * (t / step - i);
  }
  const distanceAt = (t: number) => sample(distances, t);

  const river = new THREE.Vector3();
  /** 経路上の点を、重み w で川の中心の上へ寄せる。 */
  function onRoute(distance: number, w: number, out: THREE.Vector3) {
    path.getPointAt((((distance / length) % 1) + 1) % 1, out);
    if (w > 0) {
      riverPoint(Math.atan2(out.z, out.x), river);
      out.x += (river.x - out.x) * w;
      out.z += (river.z - out.z) * w;
    }
    return out;
  }

  const overRiver = (d: number) => smoothstep(-3, 2, d) * smoothstep(23, 17, d);

  function cameraPosition(t: number, out: THREE.Vector3) {
    const d = t - start;
    const w = overRiver(d);
    onRoute(distanceAt(t), w, out);
    out.y = THREE.MathUtils.lerp(out.y, WATER_LEVEL + cameraDepth(d), w);
    // 水面がカメラの near 面を横切ると画面が割れるので、一瞬で通り抜ける
    const above = out.y - WATER_LEVEL;
    if (Math.abs(above) < 0.4) out.y = WATER_LEVEL + (above < 0 ? -0.4 : 0.4);
    return out;
  }

  const side = new THREE.Vector3();
  function birdPosition(t: number, out: THREE.Vector3) {
    const d = t - start;
    const w = overRiver(d);
    const distance = distanceAt(t);
    const lead = THREE.MathUtils.lerp(16, 12, w);
    onRoute(distance + lead, w, out);
    // 巡航中はカメラの右下を飛ぶ
    onRoute(distance + lead + 4, w, side).sub(out).normalize();
    const lateral = (1.6 + 1.4 * Math.sin(t * 0.23)) * (1 - w);
    out.x -= side.z * lateral;
    out.z += side.x * lateral;
    const cruiseHeight = cameraPosition(t, side).y - 3 + 0.6 * Math.sin(t * 0.41);
    out.y = THREE.MathUtils.lerp(cruiseHeight, WATER_LEVEL + birdDepth(d), w);
    return out;
  }

  const bird: BirdState = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), tuck: 0, effort: 1, beat: 0 };
  const next = new THREE.Vector3();
  const gaze = new THREE.Vector3();
  const toTarget = new THREE.Vector3();
  const temple = new THREE.Vector3(TEMPLE.x, TEMPLE.height + 12, TEMPLE.z);

  return {
    start,
    birdPosition,
    /** カメラを動かし、鳥の状態を返す。 */
    update(camera: THREE.Camera, t: number): BirdState {
      const d = t - start;
      cameraPosition(t, camera.position);
      birdPosition(t, bird.position);
      birdPosition(t + 0.12, next);
      bird.velocity.copy(next).sub(bird.position).divideScalar(0.12);

      onRoute(distanceAt(t) + 180, overRiver(d), gaze);
      gaze.y += cameraPosition(t, next).y - onRoute(distanceAt(t), 0, toTarget).y - 25;
      gaze.sub(camera.position).normalize();

      // 寺に近づくあいだは視線を寄せる
      toTarget.copy(temple).sub(camera.position);
      const distance = toTarget.length();
      const ahead = smoothstep(0.35, 0.8, gaze.dot(toTarget.normalize()));
      gaze.lerp(toTarget, 0.8 * ahead * smoothstep(750, 450, distance)).normalize();

      // 飛び込みのあいだは鳥を追う
      const follow = Math.max(
        // 巡航中も、鳥が画面の下へ外れない程度に視線を寄せる
        0.75 * smoothstep(2, 0.5, d),
        smoothstep(-1.5, 2, d) * smoothstep(21, 16.5, d),
        // 浮上したあとも、寺を望みつつ鳥を画面に残す
        0.65 * smoothstep(16, 18, d),
      );
      gaze.lerp(toTarget.copy(bird.position).sub(camera.position).normalize(), 0.93 * follow).normalize();
      camera.lookAt(next.copy(camera.position).add(gaze));
      // 空撮の機体のわずかな揺れ
      camera.rotateX(0.0035 * (Math.sin(t * 2.3) + 0.6 * Math.sin(t * 5.1 + 1)));
      camera.rotateY(0.003 * (Math.sin(t * 1.9 + 2) + 0.6 * Math.sin(t * 4.3)));
      camera.rotateZ(0.012 * Math.sin(t * 0.9) + 0.003 * Math.sin(t * 3.7));

      bird.beat = sample(beats, t);
      // 水中では畳んだ翼を少し開いては、後ろへ押し流して進む
      const paddling = smoothstep(4.8, 6, d) * smoothstep(14.8, 14, d);
      const open = (0.5 - 0.5 * Math.cos(bird.beat * Math.PI * 2)) ** 1.5;
      bird.tuck = smoothstep(1.6, 3.2, d) * smoothstep(15.5, 14.3, d) * (1 - 0.36 * paddling * open);
      // 数回羽ばたいては滑空する
      const cruising = 0.03 + 0.85 * smoothstep(-0.55, 0.35, Math.sin(t * 1.25 + 0.6));
      // 浮上して空へ戻るあいだは力強く羽ばたく
      bird.effort = Math.max(cruising * (1 - overRiver(d)), smoothstep(14, 15.2, d) * smoothstep(23, 19.5, d) * 1.08);
      bird.effort = Math.max(bird.effort, 0.6 * paddling);
      return bird;
    },
  };
}

export type Director = ReturnType<typeof createDirector>;
