import * as THREE from "three";
import { createSky, installHeightFog, time } from "./atmosphere.ts";
import { createBird } from "./bird.ts";
import { createFlight } from "./flight.ts";
import { createForest } from "./forest.ts";
import { createPost } from "./post.ts";
import { createSun } from "./sun.ts";
import { createTemple } from "./temple.ts";
import { createTerrain, WATER_LEVEL, WORLD_SIZE } from "./terrain.ts";
import { createWater } from "./water.ts";

installHeightFog();

const renderer = new THREE.WebGLRenderer();
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff); // 霧を有効にするためだけの指定。色と濃さは atmosphere.ts が決める

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 1, 30000);

const sun = createSun();
scene.add(...sun.objects, new THREE.HemisphereLight(0x9fc0f0, 0x2c3420, 1.7));

const terrain = createTerrain();
const forest = createForest(terrain);
const sky = createSky();

const water = createWater(WORLD_SIZE);
water.position.y = WATER_LEVEL;
scene.add(sky, terrain.mesh, water, forest.group);
const fly = createFlight(terrain);
const bird = createBird();
scene.add(createTemple(), bird.object);
const post = createPost(renderer, scene, camera);

// 水面の反射はぼやけるので、反射を描くあいだは木を簡略化する
const renderReflection = water.onBeforeRender;
water.onBeforeRender = (...args) => {
  forest.simplify(camera);
  renderReflection.apply(water, args);
  forest.update(camera);
};

window.addEventListener("resize", () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  post.resize();
});

let paused = false;
window.addEventListener("keydown", (event) => {
  if (event.code === "Space") paused = !paused;
});
document.querySelector("#hint")!.textContent = "Space: 一時停止 / 再開";

const timer = new THREE.Timer();
let seconds = 0;
renderer.setAnimationLoop((now) => {
  timer.update(now);
  if (!paused) seconds += THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
  time.value = seconds;
  fly(camera, seconds);
  camera.updateMatrixWorld();
  bird.update(camera, seconds);
  sky.position.copy(camera.position);
  forest.update(camera);
  sun.follow(camera);
  post.render();
});
