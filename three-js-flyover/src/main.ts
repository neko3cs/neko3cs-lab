import * as THREE from "three";
import { createSky, installHeightFog, time } from "./atmosphere.ts";
import { createBird } from "./bird.ts";
import { createDirector, DIVE, LOOP } from "./director.ts";
import { createSchools } from "./fish.ts";
import { smoothstep } from "./noise.ts";
import { createForest } from "./forest.ts";
import { createPost } from "./post.ts";
import { createSplashes } from "./splash.ts";
import { createShoreStones, stoneMaterial } from "./stones.ts";
import { createSun } from "./sun.ts";
import { createSurfaces } from "./surfaces.ts";
import { createTemple } from "./temple.ts";
import { createTerrain, WATER_LEVEL } from "./terrain.ts";
import { createUnderwater, UNDERWATER_COLOR } from "./underwater.ts";
import { createWater } from "./water.ts";

installHeightFog();

const renderer = new THREE.WebGLRenderer();
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.55;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.fog = new THREE.Fog(0xffffff); // 霧を有効にするためだけの指定。色と濃さは atmosphere.ts が決める

const camera = new THREE.PerspectiveCamera(55, window.innerWidth / window.innerHeight, 0.3, 30000);

const sun = createSun();
scene.add(...sun.objects, new THREE.HemisphereLight(0x8fb0e0, 0x3a3a26, 1.9));

const surfaces = createSurfaces(renderer);
const terrain = createTerrain(surfaces);
const forest = createForest(renderer, terrain);
const sky = createSky(renderer);
const stones = stoneMaterial(surfaces, terrain);

const water = createWater(surfaces, terrain);
scene.add(sky, terrain.mesh, water, forest.group, createShoreStones(terrain, stones));
const hint = document.querySelector("#hint")!;
const director = createDirector(terrain);
const bird = createBird();
const splashes = createSplashes(director);
// 水中の見せ場は、鳥が通る場所に沿って用意する
const divePoints = [6.8, DIVE.catch, 12].map((after) => director.birdPosition(director.start + after, new THREE.Vector3()));
const schools = createSchools(divePoints);
const underwater = createUnderwater(terrain, divePoints, stones);
underwater.add(schools.object);
scene.add(createTemple(), bird.object, splashes.object, underwater);
const post = createPost(renderer, scene, camera);

// 水面の反射はぼやけるので、反射を描くあいだは木を簡略化する
const renderReflection = water.onBeforeRender;
water.onBeforeRender = (...args) => {
  forest.simplify();
  renderReflection.apply(water, args);
  forest.update(camera);
};

// 画面に収まる最大の 16:9 で描く
function resize() {
  const width = Math.min(window.innerWidth, (window.innerHeight * 16) / 9);
  const height = (width * 9) / 16;
  camera.aspect = 16 / 9;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height);
  post.resize(width, height);
}
window.addEventListener("resize", resize);
resize();

let paused = false;
window.addEventListener("keydown", (event) => {
  if (event.code === "Space") paused = !paused;
});
const seekBar = document.querySelector<HTMLInputElement>("#seek")!;
const clockLabel = document.querySelector("#clock")!;
seekBar.max = String(LOOP);
seekBar.addEventListener("input", () => (seconds = Number(seekBar.value)));

// ?t=秒 で途中から再生する。?pause を足すと止めた状態で開く
const query = new URLSearchParams(location.search);
let seconds = Number(query.get("t")) || 0;
paused = query.has("pause");

const timer = new THREE.Timer();
renderer.setAnimationLoop((now) => {
  timer.update(now);
  // 最初のフレームは rAF の時刻が Timer の生成より前になり、差分が負になることがある
  if (!paused) seconds += THREE.MathUtils.clamp(timer.getDelta(), 0, 0.1);
  const loopSeconds = seconds % LOOP;
  seekBar.value = String(loopSeconds);
  clockLabel.textContent = `0:${String(Math.floor(loopSeconds)).padStart(2, "0")} / 0:${LOOP}`;
  // ループのつなぎ目は暗転させる
  const fade = smoothstep(0, 0.7, loopSeconds) * smoothstep(LOOP, LOOP - 0.8, loopSeconds);
  const sinceDive = loopSeconds - director.start;
  time.value = seconds;

  const state = director.update(camera, loopSeconds);
  camera.updateMatrixWorld();
  bird.update(state, seconds, sinceDive > DIVE.catch);
  splashes.update(loopSeconds);

  const submerged = camera.position.y < WATER_LEVEL;
  underwater.visible = submerged;
  if (submerged) schools.update(seconds, state.position);
  sky.visible = forest.group.visible = water.visible = !submerged;
  scene.background = submerged ? UNDERWATER_COLOR : null;
  sky.position.copy(camera.position);
  forest.update(camera);
  sun.follow(camera);
  post.render(submerged, seconds, fade);
  hint.textContent = "";
});
