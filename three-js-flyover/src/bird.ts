import * as THREE from "three";
import { noiseGlsl } from "./atmosphere.ts";
import type { BirdState } from "./director.ts";
import { createCaughtFish } from "./fish.ts";
import { featherMaterial } from "./feathers.ts";
import { loft } from "./loft.ts";
import { smoothstep } from "./noise.ts";
import { WATER_LEVEL } from "./terrain.ts";
import { createTail, createWing } from "./wing.ts";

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
  const tail = createTail(feathers);

  for (const x of [-0.06, 0.06]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 0.85, 8).rotateX(Math.PI / 2), dark);
    leg.position.set(x, -0.1, -0.85);
    bird.add(leg);
  }

  const wings = [createWing(1, feathers, down), createWing(-1, feathers, down)];
  bird.add(body, beak, tail, ...wings.map((wing) => wing.object));
  bird.scale.setScalar(1.5);

  // 捕まえた魚はくちばしにくわえて運ぶ
  const catchOfTheDay = createCaughtFish();
  catchOfTheDay.object.position.set(0, 0.15, 1.5);
  bird.add(catchOfTheDay.object);

  // 水中では日差しが弱まり、濡れた羽が沈んだ色になる
  const plumes = [down, feathers].map((material) => ({ color: material.color, dry: material.color.clone() }));
  const wet = new THREE.Color(0.36, 0.5, 0.52);
  const forward = new THREE.Vector3();
  const target = new THREE.Vector3();
  const tint = new THREE.Color();

  return {
    object: bird,
    update({ position, velocity, tuck, effort, beat }: BirdState, seconds: number, hasFish: boolean) {
      const depth = smoothstep(0.2, -1.5, position.y - WATER_LEVEL);
      for (const { color, dry } of plumes) color.copy(dry).lerp(tint.copy(dry).multiply(wet), depth);
      for (const wing of wings) wing.pose({ beat, effort, tuck });
      const power = effort * (1 - tuck);
      const stroke = Math.sin(beat * Math.PI * 2);
      bird.position.copy(position);
      // 打ち下ろしで体が持ち上がり、打ち上げで沈む
      bird.position.y -= 0.1 * power * stroke;
      forward.copy(velocity).normalize();
      // 水平飛行では少し頭を下げて、翼の上面を見せる
      forward.y -= 0.16 * (1 - Math.abs(forward.y)) + 0.035 * power * stroke;
      bird.lookAt(target.copy(bird.position).add(forward));
      bird.rotateZ((0.1 * Math.sin(seconds * 0.61 + 1.3) + 0.03 * Math.sin(seconds * 1.7)) * (1 - tuck));
      catchOfTheDay.object.visible = hasFish;
      if (hasFish) catchOfTheDay.update(seconds);
    },
  };
}
