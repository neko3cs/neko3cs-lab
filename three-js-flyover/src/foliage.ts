import * as THREE from "three";
import { noise } from "./noise.ts";

const SIZE = 512;
const LEAF_FILL: [number, number, number] = [170, 185, 140];

/** 決まった順序で 0〜1 を返す。実行のたびに同じ形になるようにする。 */
function sequence(seed: number): () => number {
  let i = 0;
  return () => noise(seed * 17.13 + i++ * 7.77, seed * 3.1 + i * 1.93);
}

/** 正方形の canvas に描いた絵を、透過部分の色を fill で埋めたテクスチャにする。 */
export function toTexture(fill: [number, number, number], draw: (context: CanvasRenderingContext2D) => void): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  context.scale(SIZE / 256, SIZE / 256); // 絵は 256 四方の座標で描く
  draw(context);
  const { data } = context.getImageData(0, 0, SIZE, SIZE);
  // 透明部分が黒のままだと、縮小表示で縁が黒ずむ
  for (let k = 0; k < data.length; k += 4) {
    if (data[k + 3] < 200) data.set(fill, k);
  }
  const texture = new THREE.DataTexture(new Uint8Array(data.buffer), SIZE, SIZE);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function stroke(context: CanvasRenderingContext2D, x: number, y: number, tx: number, ty: number, width: number, light: number) {
  context.strokeStyle = `rgb(${light * 0.9}, ${light}, ${light * 0.72})`;
  context.lineWidth = width;
  context.beginPath();
  context.moveTo(x, y);
  context.lineTo(tx, ty);
  context.stroke();
}

/** 左端が根元の、針葉樹の枝。小枝が左右に垂れ、その全体に細い葉がつく。 */
export function needleBranch(): THREE.Texture {
  return toTexture(LEAF_FILL, (context) => {
    const random = sequence(1);
    context.lineCap = "round";
    stroke(context, 0, 128, 240, 128, 4, 90);
    for (let i = 0; i < 64; i++) {
      const x = 4 + i * 3.7;
      const side = i % 2 === 0 ? 1 : -1;
      const reach = Math.sin(Math.min(1, x / 50 + 0.35) * 1.57) * (1 - x / 262) * (78 + 52 * random());
      const tx = x + 22 + 22 * random();
      const ty = 128 + side * reach;
      stroke(context, x, 128, tx, ty, 2, 105);
      const needles = 10 + Math.round(reach * 0.45);
      for (let n = 0; n < needles; n++) {
        const t = n / needles;
        const px = x + (tx - x) * t;
        const py = 128 + (ty - 128) * t;
        // 先端の若い葉ほど明るい
        const light = 95 + 70 * random() + 75 * t;
        for (const lean of [-1, 1]) {
          stroke(context, px, py, px + 6 + 6 * random(), py + side * 4 + lean * (3 + 7 * random()), 1.5, light);
        }
      }
    }
  });
}

/** 広葉樹の、葉のついた小枝の塊。 */
export function leafCluster(): THREE.Texture {
  return toTexture(LEAF_FILL, (context) => {
    const random = sequence(2);
    for (let i = 0; i < 26; i++) {
      const angle = random() * Math.PI * 2;
      const reach = 60 + 58 * random();
      const tx = 128 + Math.cos(angle) * reach;
      const ty = 128 + Math.sin(angle) * reach;
      stroke(context, 128, 128, tx, ty, 1.6, 80);
      for (let n = 0; n < 34; n++) {
        const t = 0.15 + 0.85 * random();
        const light = 90 + 60 * random() + 80 * t;
        context.fillStyle = `rgb(${light * 0.95}, ${light}, ${light * 0.68})`;
        context.beginPath();
        context.ellipse(
          128 + (tx - 128) * t + (random() - 0.5) * 34,
          128 + (ty - 128) * t + (random() - 0.5) * 34,
          6.5, 3.2, random() * Math.PI, 0, Math.PI * 2,
        );
        context.fill();
      }
    }
  });
}

/** 板ポリゴンを集めて 1 本の木の形状にする。 */
class Cards {
  private position: number[] = [];
  private normal: number[] = [];
  private uv: number[] = [];
  private color: number[] = [];
  private index: number[] = [];

  /** corners は uv (u0,0) (u1,0) (u0,1) (u1,1) の順。 */
  add(corners: THREE.Vector3[], center: THREE.Vector3, shade: number[], [u0, u1] = [0, 1]) {
    const first = this.position.length / 3;
    corners.forEach((corner, i) => {
      this.position.push(corner.x, corner.y, corner.z);
      // 板の向きではなく樹冠の中心から外向きの法線にして、塊としての陰影を出す
      const out = corner.clone().sub(center).normalize();
      out.y += 0.3;
      out.normalize();
      this.normal.push(out.x, out.y, out.z);
      this.uv.push(i % 2 === 0 ? u0 : u1, i < 2 ? 0 : 1);
      this.color.push(shade[i], shade[i], shade[i]);
    });
    this.index.push(first, first + 1, first + 2, first + 2, first + 1, first + 3);
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(this.color, 3));
    geometry.setIndex(this.index);
    return geometry;
  }
}

/** 高さ 1、根元が原点の針葉樹。長さの揃わない枝を、少しずつずらしながら垂らす。 */
export function conifer(whorls: number, branches: number, seed: number): THREE.BufferGeometry {
  const cards = new Cards();
  const random = sequence(seed);
  const spread = 0.2 + 0.07 * random();
  const start = 0.06 + 0.12 * random();
  for (let i = 0; i < whorls * branches; i++) {
    const t = (i + random()) / (whorls * branches);
    const y = start + t * (0.97 - start);
    const angle = i * 2.39996 + random();
    // 下から 1 割ほどで最も広がり、梢に向けてすぼまる
    const length = spread * Math.min(1, 0.7 + t * 3) * (1 - t) ** 0.8 * (0.65 + 0.6 * random()) + 0.018;
    const width = length * (0.34 + 1.4 / branches);
    const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
    const side = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(width);
    const rise = length * (0.55 * t - 0.12);
    const center = new THREE.Vector3(0, y - 0.05, 0);
    // 根元・中ほど・先端の 3 点で、枝のしなりを作る
    const spine = [
      new THREE.Vector3(0, y, 0),
      out.clone().multiplyScalar(length * 0.55).setY(y + rise * 0.6),
      out.clone().multiplyScalar(length).setY(y + rise - length * 0.38),
    ];
    const shade = [0.16, 0.62, 1.1];
    for (let k = 0; k < 2; k++) {
      cards.add(
        [
          spine[k].clone().sub(side),
          spine[k + 1].clone().sub(side),
          spine[k].clone().add(side),
          spine[k + 1].clone().add(side),
        ].map((corner, c) => corner.setY(corner.y - (c < 2 ? 1 : 0.6) * width * 0.22)),
        center,
        [shade[k], shade[k + 1], shade[k], shade[k + 1]],
        k === 0 ? [0, 0.55] : [0.55, 1],
      );
    }
  }
  return cards.build();
}

/** 高さ 1、根元が原点の広葉樹。大きさの違う葉の塊をいくつか寄せて、いびつな樹冠にする。 */
export function broadleaf(count: number, seed: number): THREE.BufferGeometry {
  const cards = new Cards();
  const random = sequence(seed);
  const lobes = Array.from({ length: 9 }, (_, i) => {
    const angle = i * 2.39996 + random();
    const reach = i === 0 ? 0 : 0.13 + 0.12 * random();
    return {
      center: new THREE.Vector3(Math.cos(angle) * reach, 0.34 + 0.42 * random() + (i === 0 ? 0.15 : 0), Math.sin(angle) * reach),
      radius: 0.13 + 0.1 * random(),
    };
  });
  const middle = new THREE.Vector3(0, 0.45, 0);
  const size = 0.95 / Math.sqrt(count) + 0.03;
  for (let i = 0; i < count; i++) {
    const lobe = lobes[i % lobes.length];
    const y = 1 - 1.75 * random();
    const angle = random() * Math.PI * 2;
    const direction = new THREE.Vector3(Math.cos(angle) * Math.sqrt(Math.max(0, 1 - y * y)), y, Math.sin(angle) * Math.sqrt(Math.max(0, 1 - y * y)));
    const at = direction.clone().multiplyScalar(lobe.radius * (0.6 + 0.5 * random())).add(lobe.center);
    const side = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).cross(direction).normalize();
    // 葉の板を外向きから傾けて、輪郭を毛羽立たせる
    const up = direction.clone().cross(side).addScaledVector(direction, random() - 0.5).normalize().multiplyScalar(size);
    side.multiplyScalar(size);
    const height = THREE.MathUtils.clamp((at.y - 0.2) / 0.7, 0, 1);
    const shade = (0.3 + 0.8 * height) * (0.7 + 0.4 * random());
    cards.add(
      [
        at.clone().sub(side).sub(up),
        at.clone().add(side).sub(up),
        at.clone().sub(side).add(up),
        at.clone().add(side).add(up),
      ],
      lobe.center.clone().lerp(middle, 0.45),
      [shade, shade, shade, shade],
    );
  }
  return cards.build();
}
