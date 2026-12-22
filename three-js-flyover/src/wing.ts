import * as THREE from "three";
import { smoothstep } from "./noise.ts";

/** 羽根 1 枚。位置は翼の骨格に沿った座標で持ち、毎フレーム骨格に合わせて置き直す。 */
interface Feather {
  /** 骨格に沿った位置。0 が肩、1 が指先 */
  span: number;
  /** 前縁から前後へのずれ */
  chord: number;
  /** 重なりの高さ */
  lift: number;
  /** 真後ろを 0 とした、外側への開き */
  angle: number;
  length: number;
  width: number;
  shade: number;
  /** 空気に押されてしなる度合い */
  flex: number;
}

/** 骨格上の 1 点の位置と向き。 */
interface Section {
  at: THREE.Vector3;
  forward: THREE.Vector3;
  outward: THREE.Vector3;
  up: THREE.Vector3;
}

const ROWS = 6;
const COLUMNS = 3;

/** 羽根の集まり。1 枚ごとに反りとしなりのある曲面にする。 */
class Feathers {
  readonly mesh: THREE.Mesh;
  private readonly feathers: Feather[];
  private readonly side: number;
  private readonly position: THREE.BufferAttribute;
  private readonly normal: THREE.BufferAttribute;
  private readonly along = new THREE.Vector3();
  private readonly across = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly n = new THREE.Vector3();

  constructor(feathers: Feather[], side: number, material: THREE.Material) {
    this.feathers = feathers;
    this.side = side;
    const uv: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    feathers.forEach(({ shade }, f) => {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLUMNS; c++) {
          uv.push(r / (ROWS - 1), c / (COLUMNS - 1));
          color.push(shade, shade, shade);
          if (r === ROWS - 1 || c === COLUMNS - 1) continue;
          const k = (f * ROWS + r) * COLUMNS + c;
          const [a, b] = side > 0 ? [k + COLUMNS, k + 1] : [k + 1, k + COLUMNS];
          index.push(k, b, a, a, b, k + COLUMNS + 1);
        }
      }
    });
    const geometry = new THREE.BufferGeometry();
    const vertices = feathers.length * ROWS * COLUMNS;
    this.position = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3);
    this.normal = new THREE.BufferAttribute(new Float32Array(vertices * 3), 3);
    geometry.setAttribute("position", this.position);
    geometry.setAttribute("normal", this.normal);
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
    geometry.setIndex(index);
    this.mesh = new THREE.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
  }

  /** bend: しなりの向きと強さ, close: 1 で羽根を閉じて重ねる */
  pose(sectionAt: (span: number) => Section, bend: number, close: number) {
    const { along, across, p, n } = this;
    let k = 0;
    for (const feather of this.feathers) {
      const { at, forward, outward, up } = sectionAt(feather.span);
      const angle = feather.angle * (1 - 0.75 * close);
      along.copy(forward).multiplyScalar(-Math.cos(angle)).addScaledVector(outward, Math.sin(angle));
      across.copy(outward).multiplyScalar(Math.cos(angle)).addScaledVector(forward, Math.sin(angle));
      const curl = feather.flex * bend - 0.1;
      for (let r = 0; r < ROWS; r++) {
        const u = r / (ROWS - 1);
        for (let c = 0; c < COLUMNS; c++, k++) {
          const v = c - 1;
          p.copy(at)
            .addScaledVector(forward, feather.chord)
            .addScaledVector(along, feather.length * u)
            .addScaledVector(across, (feather.width / 2) * v)
            // 隣の羽根の上に片側だけ重なるよう、わずかに傾ける
            .addScaledVector(up, feather.lift + curl * feather.length * u * u - 0.007 * v - 0.01 * v * v);
          n.copy(up).addScaledVector(across, 0.3 * v + 0.05).addScaledVector(along, -2 * curl * u).normalize();
          this.position.setXYZ(k, p.x * this.side, p.y, p.z);
          this.normal.setXYZ(k, n.x * this.side, n.y, n.z);
        }
      }
    }
    this.position.needsUpdate = this.normal.needsUpdate = true;
  }
}

const row = (count: number, make: (t: number) => Omit<Feather, "lift">, lift: number): Feather[] =>
  Array.from({ length: count }, (_, i) => ({ ...make(i / (count - 1)), lift: lift + (i % 2) * 0.0015 }));

const WRIST = 0.68;
/** 翼の根元では真後ろ、手首から先では外へ開いていく、羽根の向き。 */
const fan = (span: number) => 0.06 + 0.12 * span + 1.05 * smoothstep(WRIST - 0.1, 1.05, span);

const wingFeathers: Feather[] = [
  // 次列風切。肘から先の後縁を作る
  ...row(17, (t) => {
    const span = 0.02 + (WRIST - 0.02) * t;
    return { span, chord: -0.1, angle: fan(span), length: 0.5 - 0.06 * (1 - t) ** 2, width: 0.15, shade: 0.93, flex: 0.35 };
  }, 0),
  // 初列風切。翼の先端を作る長い羽根
  ...row(11, (t) => ({
    span: WRIST + (1 - WRIST) * t,
    chord: -0.07 * (1 - t) - 0.01,
    angle: 0.24 + 1.16 * t ** 1.15,
    length: 0.52 + 0.2 * Math.sin(Math.PI * (0.12 + 0.7 * t)),
    width: 0.165 - 0.075 * t,
    shade: 0.92,
    flex: 0.7 + 0.5 * t,
  }), 0.002),
  // 雨覆。前縁に近いほど短い羽根が重なる
  ...row(28, (t) => ({ span: 0.01 + 0.97 * t, chord: -0.05, angle: fan(t), length: 0.31 - 0.07 * t, width: 0.12, shade: 0.97, flex: 0.12 }), 0.014),
  ...row(32, (t) => ({ span: 0.01 + 0.97 * t, chord: -0.015, angle: fan(t), length: 0.2 - 0.06 * t, width: 0.1, shade: 1, flex: 0.05 }), 0.024),
  ...row(36, (t) => ({ span: 0.01 + 0.97 * t, chord: 0.012, angle: fan(t), length: 0.12 - 0.04 * t, width: 0.085, shade: 1, flex: 0 }), 0.03),
];

const tailFeathers: Feather[] = row(11, (t) => ({
  span: t,
  chord: 0,
  angle: (t - 0.5) * 0.8,
  length: 0.44 - Math.abs(t - 0.5) * 0.12,
  width: 0.1,
  shade: 0.95,
  flex: 0.2,
}), 0);

const makeSection = (): Section => ({
  at: new THREE.Vector3(),
  forward: new THREE.Vector3(0, 0, 1),
  outward: new THREE.Vector3(1, 0, 0),
  up: new THREE.Vector3(0, 1, 0),
});

export function createTail(material: THREE.Material): THREE.Mesh {
  const tail = new Feathers(tailFeathers, 1, material);
  const section = makeSection();
  tail.pose((t) => {
    section.at.set((t - 0.5) * 0.12, 0.045 - 0.02 * Math.abs(t - 0.5), -0.38);
    return section;
  }, 0.05, 0);
  return tail.mesh;
}

const STEPS = 32;
const REACH = 1.16;
const RING = 12;

export interface WingPose {
  /** 羽ばたきの位相 (周)。整数のとき翼が最も高い */
  beat: number;
  /** 羽ばたきの大きさ。0 で滑空 */
  effort: number;
  /** 1 で翼を畳みきる */
  tuck: number;
}

/** 羽ばたきによる翼の傾きの目安。動きのぶれの計算に使う。 */
export const strokeAngle = (beat: number, effort: number, tuck: number) =>
  effort * (1 - tuck) * 0.75 * Math.cos(beat * Math.PI * 2 - 0.6);

/** 片翼。骨格を 1 本の曲線として動かし、羽根と前縁の腕をそれに沿わせる。 */
export function createWing(side: number, feather: THREE.Material, down: THREE.Material) {
  const feathers = new Feathers(wingFeathers, side, feather);
  const sections = Array.from({ length: STEPS + 1 }, makeSection);

  // 前縁の腕。肩で太く、指先へ細くなる
  const armPosition = new THREE.BufferAttribute(new Float32Array((STEPS + 1) * (RING + 1) * 3), 3);
  const armNormal = new THREE.BufferAttribute(new Float32Array((STEPS + 1) * (RING + 1) * 3), 3);
  const armUv: number[] = [];
  const armIndex: number[] = [];
  for (let i = 0; i <= STEPS; i++) {
    for (let j = 0; j <= RING; j++) {
      armUv.push(j / RING, i / STEPS);
      if (i === STEPS || j === RING) continue;
      const k = i * (RING + 1) + j;
      const [a, b] = side > 0 ? [k + 1, k + RING + 1] : [k + RING + 1, k + 1];
      armIndex.push(k, a, b, b, a, k + RING + 2);
    }
  }
  const armGeometry = new THREE.BufferGeometry();
  armGeometry.setAttribute("position", armPosition);
  armGeometry.setAttribute("normal", armNormal);
  armGeometry.setAttribute("uv", new THREE.Float32BufferAttribute(armUv, 2));
  armGeometry.setIndex(armIndex);
  const arm = new THREE.Mesh(armGeometry, down);
  arm.frustumCulled = false;
  arm.castShadow = true;

  const p = new THREE.Vector3();
  const n = new THREE.Vector3();
  const between = makeSection();
  function sectionAt(span: number): Section {
    const x = Math.min(STEPS - 0.001, span * STEPS);
    const i = Math.floor(x);
    const a = sections[i];
    const b = sections[i + 1];
    between.at.lerpVectors(a.at, b.at, x - i);
    between.forward.lerpVectors(a.forward, b.forward, x - i).normalize();
    between.outward.lerpVectors(a.outward, b.outward, x - i).normalize();
    between.up.lerpVectors(a.up, b.up, x - i).normalize();
    return between;
  }

  return {
    object: new THREE.Group().add(feathers.mesh, arm),
    pose({ beat, effort, tuck }: WingPose) {
      const power = effort * (1 - tuck);
      // 打ち下ろしはゆっくり、打ち上げは速く
      const turn = beat * Math.PI * 2;
      const phase = turn - 0.3 * Math.sin(turn);
      const rising = smoothstep(-0.15, 0.9, -Math.sin(phase - 0.25));
      const falling = smoothstep(-0.15, 0.9, Math.sin(phase - 0.15));
      // 打ち上げでは肘と手首を曲げて翼をすぼめ、空気の抵抗を逃がす
      const flex = power * 0.36 * rising;

      const at = new THREE.Vector3(0.07, 0.075, 0.34);
      for (let i = 0; i <= STEPS; i++) {
        const span = i / STEPS;
        const forearm = smoothstep(0.24, 0.42, span);
        const hand = smoothstep(WRIST - 0.12, WRIST + 0.12, span);
        // 肩から指先へ遅れて伝わる波。先端ほど大きく動く
        const wave = Math.cos(phase - 1.15 * span);
        const elevation =
          0.16 - 0.24 * span * (1 - 0.6 * power) + // 滑空時はゆるい弓なり
          power * (0.12 + (0.52 + 0.26 * span) * wave) -
          power * 0.34 * rising * hand;
        // 畳むときは関節で折らず、翼全体を後ろへなびかせて体に沿わせる
        const sweep =
          flex * (1.0 * (1 - forearm) - 0.55 * forearm * (1 - hand) + 1.2 * hand) +
          (1 - tuck) * (0.1 * hand - 0.08 * (1 - hand)) +
          tuck * (0.95 + 0.5 * span);
        // 腕の羽根は骨が動いてもほぼ後ろを向き、手の羽根は手と一緒に回る
        const heading = (sweep - tuck * (0.95 + 0.5 * span)) * (0.25 + 0.75 * hand) + 0.16 * tuck;
        // 畳んだ翼の面は、背中から脇腹へ回り込む
        const drape = elevation - 0.75 * tuck;
        const rise = elevation * (1 - tuck) - 0.1 * tuck;
        const twist = span * power * (0.42 * rising - 0.3 * falling) + 0.05 * (1 - tuck);

        const section = sections[i];
        section.at.copy(at);
        section.outward.set(Math.cos(heading) * Math.cos(drape), Math.sin(drape), -Math.sin(heading) * Math.cos(drape));
        section.forward.set(Math.sin(heading), 0, Math.cos(heading)).applyAxisAngle(section.outward, -twist);
        section.up.crossVectors(section.forward, section.outward).normalize();
        const step = (REACH * (1 - 0.3 * tuck)) / STEPS;
        at.x += Math.cos(sweep) * Math.cos(rise) * step;
        at.y += Math.sin(rise) * step;
        at.z -= Math.sin(sweep) * Math.cos(rise) * step;
      }

      for (let i = 0; i <= STEPS; i++) {
        const span = i / STEPS;
        const { at: center, forward, up } = sections[i];
        const thick = 0.02 + 0.055 * (1 - span) ** 1.5;
        const deep = 0.028 + 0.075 * (1 - span) ** 1.3;
        for (let j = 0; j <= RING; j++) {
          const angle = (j / RING) * Math.PI * 2;
          const k = i * (RING + 1) + j;
          p.copy(center).addScaledVector(forward, Math.cos(angle) * deep - deep * 0.55).addScaledVector(up, Math.sin(angle) * thick + 0.008);
          n.copy(forward).multiplyScalar(Math.cos(angle) * 0.5).addScaledVector(up, 0.45 + 0.55 * Math.sin(angle)).normalize();
          armPosition.setXYZ(k, p.x * side, p.y, p.z);
          armNormal.setXYZ(k, n.x * side, n.y, n.z);
        }
      }
      armPosition.needsUpdate = armNormal.needsUpdate = true;
      feathers.pose(sectionAt, 0.1 * (1 - tuck) + power * (0.34 * falling - 0.22 * rising), Math.min(1, tuck + flex * 0.9));
    },
  };
}
