import * as THREE from "three";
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
function particles(list: Particle[], gravity: number, air: boolean, clock: { value: number }) {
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
      void main() {
        float age = clock - timing.x;
        vec3 p = position + velocity * age;
        p.y += 0.5 * gravity * age * age;
        ${air ? "" : "p.x += sin(age * 5.0 + timing.x * 40.0) * 0.15;"}
        float alive = step(0.0, age) * step(age, timing.y);
        alive *= ${air ? `step(${WATER_LEVEL.toFixed(1)} - 0.2, p.y)` : `step(p.y, ${WATER_LEVEL.toFixed(1)} - 0.1)`};
        vAlpha = alive * (1.0 - smoothstep(0.6, 1.0, age / timing.y));
        vec4 view = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = alive * min(timing.z * 600.0 / -view.z, 22.0);
      }
    `,
    fragmentShader: /* glsl */ `
      varying float vAlpha;
      void main() {
        float r = length(gl_PointCoord * 2.0 - 1.0);
        ${air
          ? "float shape = smoothstep(1.0, 0.2, r) * 0.75;"
          : "float shape = smoothstep(1.0, 0.85, r) * (0.2 + 0.7 * smoothstep(0.5, 0.95, r)) + smoothstep(0.3, 0.0, length(gl_PointCoord - 0.35));"}
        if (vAlpha * shape < 0.01) discard;
        gl_FragColor = vec4(vec3(0.92, 0.97, 1.0), vAlpha * shape);
        #include <colorspace_fragment>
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
      void main() {
        float age = clock - birth;
        if (age < 0.0 || age > 6.0) discard;
        float r = length(vPlane);
        float rings = 0.0;
        for (int i = 0; i < 4; i++) {
          float radius = max(age - float(i) * 0.35, 0.0) * 5.0;
          rings += smoothstep(0.7, 0.0, abs(r - radius)) * step(0.01, radius) * (1.0 - float(i) * 0.2);
        }
        float foam = smoothstep(2.4, 0.0, r) * (0.2 + 0.25 * step(0.5, fract(sin(dot(floor(vPlane * 4.0), vec2(12.9, 78.2))) * 43758.5))) * (1.0 - smoothstep(0.2, 2.5, age));
        float alpha = (rings * 0.5 * (1.0 - age / 6.0) + foam);
        gl_FragColor = vec4(0.93, 0.97, 1.0, clamp(alpha, 0.0, 0.85));
        #include <colorspace_fragment>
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

  for (const [event, strength] of [[DIVE.enter, 1], [DIVE.exit, 0.85]] as const) {
    const birth = director.start + event;
    const at = director.birdPosition(birth, new THREE.Vector3()).setY(WATER_LEVEL);
    const drops: Particle[] = Array.from({ length: Math.round(2200 * strength ** 4) }, (_, i) => {
      const angle = random(i, 1) * Math.PI * 2;
      const column = i % 4 === 0;
      const out = column ? random(i, 2) * 1.5 : 2 + random(i, 2) * 7;
      return {
        origin: at.clone().add(new THREE.Vector3(Math.cos(angle) * 0.8, 0, Math.sin(angle) * 0.8)),
        velocity: new THREE.Vector3(Math.cos(angle) * out, (column ? 8 + 11 * random(i, 3) : 4 + 8 * random(i, 3)) * strength, Math.sin(angle) * out),
        birth: birth + random(i, 4) * 0.25,
        life: 1.2 + 1.6 * random(i, 17),
        size: i % 17 === 0 ? 0.42 : 0.03 + 0.15 * random(i, 5) ** 2,
      };
    });
    group.add(particles(drops, -14, true, clock), ripples(at, birth, clock));
  }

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
      size: 0.03 + 0.2 * random(i, 11) ** 2,
    });
  }
  group.add(particles(bubbles, 0.4, false, clock));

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
  group.add(particles(motes, 0, false, clock));

  return {
    object: group,
    update(loopSeconds: number) {
      clock.value = loopSeconds;
    },
  };
}
