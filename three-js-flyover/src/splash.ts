import * as THREE from "three";
import { noiseGlsl } from "./atmosphere.ts";
import { type Director, DIVE } from "./director.ts";
import { WATER_LEVEL } from "./terrain.ts";

const random = (i: number, n: number) => {
  const v = Math.sin(i * 57.3 + n * 113.1) * 15731.743;
  return v - Math.floor(v);
};

interface Particle {
  origin: THREE.Vector3;
  velocity: THREE.Vector3;
  birth: number;
  life: number;
  size: number;
}

/** 放物運動する粒子。時刻だけで位置が決まるので、一時停止や巻き戻しに追従する。 */
function particles(list: Particle[], gravity: number, look: "drop" | "mist" | "bubble", clock: { value: number }) {
  const air = look !== "bubble";
  const geometry = new THREE.BufferGeometry();
  const attribute = (name: string, size: number, values: (p: Particle) => number[]) =>
    geometry.setAttribute(name, new THREE.Float32BufferAttribute(list.flatMap(values), size));
  attribute("position", 3, (p) => p.origin.toArray());
  attribute("velocity", 3, (p) => p.velocity.toArray());
  attribute("timing", 3, (p) => [p.birth, p.life, p.size]);

  const material = new THREE.ShaderMaterial({
    uniforms: { clock, gravity: { value: gravity } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `
      attribute vec3 velocity;
      attribute vec3 timing;
      uniform float clock;
      uniform float gravity;
      varying float vAlpha;
      varying vec2 vAlong;
      varying float vStretch;
      void main() {
        float age = clock - timing.x;
        vec3 p = position + velocity * age;
        p.y += 0.5 * gravity * age * age;
        ${air ? "" : "p.x += sin(age * 5.0 + timing.x * 40.0) * 0.15;"}
        float alive = step(0.0, age) * step(age, timing.y);
        alive *= ${air ? `step(${WATER_LEVEL.toFixed(1)} - 0.2, p.y)` : `step(p.y, ${WATER_LEVEL.toFixed(1)} - 0.1)`};
        vec4 view = viewMatrix * vec4(p, 1.0);
        // カメラのすぐ前の粒は、ぼやけた大きな玉になるので消す
        vAlpha = alive * (1.0 - smoothstep(0.6, 1.0, age / timing.y)) * smoothstep(2.0, 9.0, -view.z);
        gl_Position = projectionMatrix * view;
        // 露光のあいだに動いたぶんだけ、進む向きに伸ばす
        vec3 motion = mat3(viewMatrix) * (velocity + vec3(0.0, gravity * age, 0.0));
        float streak = ${look === "drop" ? "length(motion.xy) * 0.022" : "0.0"};
        vAlong = streak > 0.0 ? normalize(motion.xy) : vec2(1.0, 0.0);
        float size = timing.z${look === "mist" ? " * (1.0 + 1.6 * age)" : ""};
        vStretch = (size + streak) / size;
        gl_PointSize = alive * min((size + streak) * 900.0 / -view.z, ${look === "mist" ? "420.0" : "110.0"});
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      varying vec2 vAlong;
      varying float vStretch;
      void main() {
        vec2 q = (gl_PointCoord * 2.0 - 1.0) * vec2(1.0, -1.0);
        q = vec2(dot(q, vAlong), dot(q, vec2(-vAlong.y, vAlong.x)) * vStretch);
        float r = length(q);
        ${look === "drop"
          ? "float shape = smoothstep(1.0, 0.0, r) * 0.42;"
          : look === "mist"
          ? "float shape = pow(max(1.0 - r, 0.0), 1.5) * 0.035;"
          : "float shape = smoothstep(1.0, 0.85, r) * (0.06 + 0.55 * smoothstep(0.55, 0.95, r)) + 0.8 * smoothstep(0.16, 0.0, length(gl_PointCoord - 0.34));"}
        if (vAlpha * shape < 0.01) discard;
        gl_FragColor = vec4(${air ? "vec3(0.95, 0.95, 0.93)" : "vec3(0.35, 0.72, 0.70)"}, vAlpha * shape);
      }
    `,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return points;
}

/** 水面に広がる波紋の輪。 */
function ripples(at: THREE.Vector3, birth: number, clock: { value: number }) {
  const material = new THREE.ShaderMaterial({
    uniforms: { clock, birth: { value: birth } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 vPlane;
      void main() {
        vPlane = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float clock;
      uniform float birth;
      varying vec2 vPlane;
      ${noiseGlsl}
      void main() {
        float age = clock - birth;
        if (age < 0.0 || age > 6.0) discard;
        float r = length(vPlane);
        // 波は細かいほど先に消え、広がるほど低くなる
        float front = age * 4.2;
        float rings = sin((r - front) * 3.2) * smoothstep(front + 0.3, front - 0.4, r) * smoothstep(front - 9.0, front - 1.0, r);
        float broken = valueNoise(vPlane * 2.1 + 4.0) * 0.4 + valueNoise(vPlane * 6.3) * 0.32 + valueNoise(vPlane * 17.0) * 0.28;
        float reach = 1.4 + 2.6 * sqrt(age);
        float foam = smoothstep(reach, reach * 0.35, r) * smoothstep(0.30 + age * 0.13, 0.62 + age * 0.10, broken) * (1.0 - smoothstep(1.0, 5.0, age));
        float alpha = max(rings, 0.0) * 0.16 * (1.0 - age / 6.0) + foam * 0.6;
        gl_FragColor = vec4(0.70, 0.74, 0.74, clamp(alpha, 0.0, 0.8));
      }
    `,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), material);
  mesh.position.set(at.x, WATER_LEVEL + 0.15, at.z);
  return mesh;
}

export function createSplashes(director: Director) {
  // 一周ごとに同じ演出を繰り返すため、時刻は一周内の秒数を使う
  const clock = { value: 0 };
  const group = new THREE.Group();
  const bubbles: Particle[] = [];

  for (const [event, strength] of [[DIVE.enter, 1], [DIVE.exit, 0.68]] as const) {
    const birth = director.start + event;
    const at = director.birdPosition(birth, new THREE.Vector3()).setY(WATER_LEVEL);
    // 水は均一には散らず、何本もの筋になって跳ねる
    const drops: Particle[] = Array.from({ length: Math.round(9000 * strength ** 3) }, (_, i) => {
      const jet = Math.floor(random(i, 1) * 34);
      const spread = (random(i, 2) + random(i, 18) - 1) * 0.16;
      const angle = random(jet, 30) * Math.PI * 2 + spread;
      const column = jet % 5 === 0;
      // 筋の先端ほど速い
      const reach = (0.45 + 0.55 * random(i, 3)) * (0.6 + 0.4 * random(jet, 31));
      const out = (column ? 1.4 : 7.5) * reach;
      return {
        origin: at.clone().add(new THREE.Vector3(Math.cos(angle) * 0.8, 0, Math.sin(angle) * 0.8)),
        velocity: new THREE.Vector3(Math.cos(angle) * out, ((column ? 15 : 10) * reach + spread * 4) * strength, Math.sin(angle) * out),
        birth: birth + random(i, 4) * 0.14,
        life: 0.8 + 1.5 * random(i, 17),
        size: 0.007 + 0.05 * random(i, 5) ** 5,
      };
    });
    // 細かな飛沫が霧のように漂う
    const mist: Particle[] = Array.from({ length: 170 }, (_, i) => {
      const angle = random(i, 21) * Math.PI * 2;
      const out = 0.5 + 3.5 * random(i, 22);
      return {
        origin: at.clone().add(new THREE.Vector3(Math.cos(angle) * 0.7, 0.2, Math.sin(angle) * 0.7)),
        velocity: new THREE.Vector3(Math.cos(angle) * out, (1.5 + 6 * random(i, 23)) * strength, Math.sin(angle) * out),
        birth: birth + random(i, 24) * 0.2,
        life: 0.9 + 1.1 * random(i, 25),
        size: 0.7 + 1.1 * random(i, 26),
      };
    });
    group.add(particles(drops, -9.8, "drop", clock), particles(mist, -5, "mist", clock), ripples(at, birth, clock));
  }

  // 飛び立った鳥の体から滴る水
  const drips: Particle[] = Array.from({ length: 1500 }, (_, i) => {
    const birth = director.start + DIVE.exit + 1.7 * random(i, 40) ** 1.6;
    const origin = director.birdPosition(birth, new THREE.Vector3());
    const velocity = director.birdPosition(birth + 0.05, new THREE.Vector3()).sub(origin).multiplyScalar(20 * 0.55);
    origin.x += (random(i, 41) - 0.5) * 1.6;
    origin.y -= 0.2 * random(i, 42);
    origin.z += (random(i, 43) - 0.5) * 1.6;
    velocity.y += (random(i, 44) - 0.6) * 1.5;
    return { origin, velocity, birth, life: 1.6, size: 0.006 + 0.022 * random(i, 45) ** 3 };
  });
  group.add(particles(drips, -9.8, "drop", clock));

  // 水中で鳥が引く泡
  const trail = new THREE.Vector3();
  for (let i = 0; i < 1800; i++) {
    const after = DIVE.enter + 0.1 + (DIVE.exit - DIVE.enter) * random(i, 6) ** 2;
    const birth = director.start + after;
    director.birdPosition(birth, trail);
    const spread = after < DIVE.enter + 1.5 ? 2.2 : 0.5;
    bubbles.push({
      origin: trail.clone().add(new THREE.Vector3((random(i, 7) - 0.5) * spread, (random(i, 8) - 0.5) * spread, (random(i, 9) - 0.5) * spread)),
      velocity: new THREE.Vector3(0, 0.6 + 2.2 * random(i, 10), 0),
      birth,
      life: 5,
      size: 0.015 + 0.13 * random(i, 11) ** 3,
    });
  }
  group.add(particles(bubbles, 0.4, "bubble", clock));

  // 水中を漂う細かな浮遊物
  const motes: Particle[] = Array.from({ length: 2500 }, (_, i) => {
    const birth = director.start + DIVE.enter + (DIVE.exit - DIVE.enter + 2) * random(i, 12);
    director.birdPosition(birth, trail);
    return {
      origin: trail.clone().add(new THREE.Vector3((random(i, 13) - 0.5) * 30, (random(i, 14) - 0.5) * 12, (random(i, 15) - 0.5) * 30)),
      velocity: new THREE.Vector3(0.1, 0.05, 0),
      birth: director.start,
      life: 30,
      size: 0.02 + 0.03 * random(i, 16),
    };
  });
  group.add(particles(motes, 0, "bubble", clock));

  return {
    object: group,
    update(loopSeconds: number) {
      clock.value = loopSeconds;
    },
  };
}
