import * as THREE from "three";
import { toTexture } from "./foliage.ts";

/** 左端が根元の羽根 1 枚。羽軸、羽枝の筋、片側の影を描く。 */
function featherTexture(): THREE.Texture {
  return toTexture([236, 238, 240], (context) => {
    const outline = new Path2D();
    outline.moveTo(2, 128);
    outline.bezierCurveTo(50, 40, 200, 34, 254, 122);
    outline.bezierCurveTo(215, 214, 60, 214, 2, 128);
    const shade = context.createLinearGradient(0, 40, 0, 216);
    shade.addColorStop(0, "rgb(222, 225, 230)");
    shade.addColorStop(0.45, "rgb(255, 255, 255)");
    shade.addColorStop(1, "rgb(230, 232, 236)");
    context.fillStyle = shade;
    context.fill(outline);
    context.save();
    context.clip(outline);
    context.strokeStyle = "rgba(130, 138, 152, 0.22)";
    context.lineWidth = 1.2;
    for (let x = -60; x < 256; x += 5) {
      for (const side of [-1, 1]) {
        context.beginPath();
        context.moveTo(x, 128);
        context.quadraticCurveTo(x + 40, 128 + side * 40, x + 76, 128 + side * 92);
        context.stroke();
      }
    }
    context.restore();
    // 縁を暗くして、重なった羽根の境目を見せる
    context.strokeStyle = "rgba(190, 195, 204, 0.55)";
    context.lineWidth = 4;
    context.stroke(outline);
    context.strokeStyle = "rgb(150, 146, 136)";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(2, 128);
    context.lineTo(232, 126);
    context.stroke();
  });
}

export function featherMaterial(): THREE.Material {
  const map = featherTexture();
  const material = new THREE.MeshLambertMaterial({
    map,
    color: 0xc6c8ca,
    emissive: 0x15171b,
    emissiveMap: map,
    side: THREE.DoubleSide,
    vertexColors: true,
    alphaTest: 0.5,
    alphaToCoverage: true,
  });
  material.onBeforeCompile = (shader) => {
    // 裏から見ても法線を反転させず、翼の下面が黒くつぶれないようにする
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\nnormal = normalize(vNormal);",
    );
  };
  return material;
}

const CHORD = 1.3;

export interface Feather {
  /** 根元の位置 (x, y, z) */
  root: [number, number, number];
  /** 根元から先端への向き。0 が真後ろ (-z) で、大きいほど +x へ開く。 */
  angle: number;
  length: number;
  width: number;
  shade: number;
}

/** 水平に寝かせた羽根をまとめて 1 つの形状にする。side が -1 なら左右を反転する。 */
export function featherGeometry(feathers: Feather[], side = 1): THREE.BufferGeometry {
  const position: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  for (const { root: [x, y, z], angle, length, width, shade } of feathers) {
    const first = position.length / 3;
    const along = [Math.sin(angle) * length, -Math.cos(angle) * length * CHORD];
    const across = [(Math.cos(angle) * width) / 2, (Math.sin(angle) * width) / 2];
    for (const [u, v] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const offset = v * 2 - 1;
      position.push(
        (x + along[0] * u + across[0] * offset) * side,
        // 先端を少し垂らして翼に丸みを出す
        y - 0.05 * u * u,
        z * CHORD + along[1] * u + across[1] * offset,
      );
      uv.push(u, v);
      color.push(shade, shade, shade);
    }
    // 左右反転すると面の表裏が入れ替わるので、表が常に上を向くように頂点の順序を変える
    const order = side > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 2, 1, 3];
    index.push(...order.map((i) => first + i));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(color, 3));
  geometry.setIndex(index);
  return geometry;
}

const row = (count: number, make: (t: number, i: number) => Feather) =>
  Array.from({ length: count }, (_, i) => make(i / (count - 1), i));

/** 肩から肘まで: 次列風切と、その上に重なる 2 段の雨覆。 */
export const innerWing: Feather[] = [
  ...row(13, (t, i) => ({ root: [t * 0.86, i * 0.0015, 0.1], angle: t * 0.12, length: 0.54, width: 0.3, shade: 0.9 })),
  ...row(14, (t, i) => ({ root: [t * 0.86, 0.024 + i * 0.001, 0.24], angle: 0.1, length: 0.4, width: 0.26, shade: 0.96 })),
  ...row(18, (t, i) => ({ root: [t * 0.86, 0.045 + i * 0.0007, 0.37], angle: 0.2, length: 0.27, width: 0.2, shade: 1 })),
];

/** 肘から先: 先端ほど外へ開く初列風切と、雨覆。 */
export const outerWing: Feather[] = [
  ...row(12, (t, i) => ({
    root: [t * 0.82, i * 0.0015, 0.14 - t * 0.14],
    angle: 0.12 + t ** 1.6 * 1.35,
    length: 0.54 + Math.sin(t * Math.PI * 0.8) * 0.16,
    width: 0.3 - t * 0.14,
    shade: 0.88,
  })),
  ...row(14, (t, i) => ({ root: [t * 0.84, 0.026 + i * 0.001, 0.25 - t * 0.2], angle: 0.2 + t, length: 0.38 - t * 0.1, width: 0.2, shade: 0.96 })),
  ...row(16, (t, i) => ({ root: [t * 0.84, 0.047 + i * 0.0007, 0.36 - t * 0.27], angle: 0.35 + t, length: 0.26 - t * 0.08, width: 0.16, shade: 1 })),
];

export const tailFan: Feather[] = row(9, (t, i) => ({
  root: [(t - 0.5) * 0.14, 0.02 + i * 0.001, -0.4],
  angle: (t - 0.5) * 0.85,
  length: 0.44 - Math.abs(t - 0.5) * 0.14,
  width: 0.11,
  shade: 0.93,
}));
