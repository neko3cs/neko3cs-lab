import * as THREE from "three";
import { noiseGlsl } from "./atmosphere.ts";
import type { BirdState } from "./director.ts";
import { createCaughtFish } from "./fish.ts";
import { featherGeometry, featherMaterial, innerWing, outerWing, tailFan } from "./feathers.ts";
import { loft, type Section } from "./loft.ts";

/** 翼の前縁を覆う、腕の丸み。 */
function arm(side: number, length: number, from: number, to: number, material: THREE.Material) {
  const sections: Section[] = [
    [0, 0, 0.05, 0.03],
    [length * 0.35, 0.004, 0.062, 0.034],
    [length * 0.75, 0.002, 0.048, 0.026],
    [length, 0, 0.022, 0.014],
  ];
  const geometry = loft(sections, 24, 14);
  // 羽根と同じ上向きの法線に寄せ、下から見ても腕だけ黒く浮かないようにする
  const normal = geometry.getAttribute("normal");
  for (let k = 0; k < normal.count; k++) normal.setXYZ(k, normal.getX(k) * 0.3, 1, normal.getZ(k) * 0.3);
  geometry.normalizeNormals();
  const mesh = new THREE.Mesh(geometry, material);
  // 断面を並べる z 軸を、翼の外側へ向ける
  mesh.rotation.y = side * (Math.PI / 2 + Math.atan2(from - to, length));
  mesh.position.set(0, 0.035, from);
  return mesh;
}

function wing(side: number, material: THREE.Material, down: THREE.Material) {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.14, 0.08, 0);
  const elbow = new THREE.Group();
  elbow.position.x = side * 0.85;
  shoulder.add(new THREE.Mesh(featherGeometry(innerWing, side), material), arm(side, 0.88, 0.44, 0.46, down), elbow);
  elbow.add(new THREE.Mesh(featherGeometry(outerWing, side), material), arm(side, 0.86, 0.46, 0.12, down));
  return { side, shoulder, elbow };
}

/** 体を覆う羽毛。根元から先へ重なる小さな羽の筋を、濃淡と凹凸で表す。 */
function plumage() {
  const material = new THREE.MeshLambertMaterial({ color: 0xc9cac8, emissive: 0x2c2e31 });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vPlume;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvPlume = uv;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>
        varying vec2 vPlume;
        ${noiseGlsl}
        float plume(vec2 p) {
          vec2 cell = p * vec2(26.0, 46.0);
          cell.x += 0.5 * mod(floor(cell.y), 2.0);
          vec2 f = fract(cell) - vec2(0.5, 0.0);
          float edge = smoothstep(0.0, 0.5, f.y + f.x * f.x * 1.6);
          return edge * 0.6 + 0.4 * valueNoise(p * vec2(190.0, 50.0));
        }`)
      .replace("#include <color_fragment>", `#include <color_fragment>
        float down = plume(vPlume);
        diffuseColor.rgb *= 0.84 + 0.2 * down;`)
      .replace("#include <normal_fragment_begin>", `#include <normal_fragment_begin>
        normal = normalize(normal + vec3(dFdx(down), dFdy(down), 0.0) * -0.25);`);
  };
  return material;
}

/** 白鷺。 */
export function createBird() {
  const yellow = new THREE.MeshPhongMaterial({ color: 0xb98a26, specular: 0x444030, shininess: 40 });
  const dark = new THREE.MeshPhongMaterial({ color: 0x14130f, specular: 0x333333, shininess: 30 });

  const down = plumage();

  const bird = new THREE.Group();
  // 尾の付け根から胸、折りたたんだ首、頭までをひとつながりにする
  const body = new THREE.Mesh(
    loft(
      [
        [-0.56, 0.05, 0.02, 0.015],
        [-0.4, 0.035, 0.09, 0.065],
        [-0.15, 0.01, 0.165, 0.14],
        [0.12, -0.01, 0.185, 0.175],
        [0.36, -0.03, 0.145, 0.155],
        [0.52, -0.06, 0.085, 0.12],
        [0.66, -0.03, 0.055, 0.085],
        [0.78, 0.06, 0.045, 0.058],
        [0.9, 0.13, 0.043, 0.05],
        [1.0, 0.165, 0.052, 0.056],
        [1.09, 0.175, 0.055, 0.058],
        [1.17, 0.168, 0.036, 0.036],
        [1.22, 0.163, 0.02, 0.02],
      ],
      90,
      28,
    ),
    down,
  );
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.023, 0.36, 10).rotateX(Math.PI / 2), yellow);
  beak.position.set(0, 0.16, 1.37);
  for (const x of [-0.046, 0.046]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 10, 8), dark);
    eye.position.set(x, 0.187, 1.12);
    bird.add(eye);
  }

  const feathers = featherMaterial();
  const tail = new THREE.Mesh(featherGeometry(tailFan), feathers);

  for (const x of [-0.06, 0.06]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.85, 8).rotateX(Math.PI / 2), dark);
    leg.position.set(x, -0.1, -0.85);
    bird.add(leg);
  }

  const wings = [wing(1, feathers, down), wing(-1, feathers, down)];
  bird.add(body, beak, tail, ...wings.map((w) => w.shoulder));
  bird.scale.setScalar(1.5);

  // 捕まえた魚はくちばしにくわえて運ぶ
  const catchOfTheDay = createCaughtFish();
  catchOfTheDay.position.set(0, 0.15, 1.5);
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
