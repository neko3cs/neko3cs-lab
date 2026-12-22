import * as THREE from "three";
import { createSky, installHeightFog, sunDirection, time } from "./atmosphere.ts";
import { createFlight } from "./flight.ts";
import { createForest } from "./forest.ts";
import { createTerrain, WATER_LEVEL, WORLD_SIZE } from "./terrain.ts";
import { createWater } from "./water.ts";

installHeightFog();

const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff); // 霧を有効にするためだけの指定。色と濃さは atmosphere.ts が決める

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 1, 30000);

const sunLight = new THREE.DirectionalLight(0xffd39a, 3.8);
sunLight.position.copy(sunDirection);
scene.add(sunLight, new THREE.HemisphereLight(0xa9c6ee, 0x1c2214, 0.9));

const terrain = createTerrain();
const forest = createForest(terrain);
const sky = createSky();

const water = createWater(WORLD_SIZE);
water.position.y = WATER_LEVEL;
scene.add(sky, terrain.mesh, water, forest.group);
const fly = createFlight(terrain);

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
  sky.position.copy(camera.position);
  forest.update(camera);
  renderer.render(scene, camera);
});
