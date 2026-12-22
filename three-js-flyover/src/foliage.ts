import * as THREE from "three";
import { noise } from "./noise.ts";

const SIZE = 256;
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

/** 左端が根元の、針葉樹の枝。 */
export function needleBranch(): THREE.Texture {
  return toTexture(LEAF_FILL, (context) => {
    const random = sequence(1);
    context.lineCap = "round";
    stroke(context, 0, 128, 236, 128, 7, 130);
    for (let i = 0; i < 46; i++) {
      const x = 6 + i * 4.9;
      const side = i % 2 === 0 ? 1 : -1;
      const reach = (1 - x / 270) * (70 + 45 * random());
      const tx = x + 26 + 14 * random();
      const ty = 128 + side * reach;
      stroke(context, x, 128, tx, ty, 4, 150);
      for (let n = 0; n < 14; n++) {
        const t = n / 14;
        const px = x + (tx - x) * t;
        const py = 128 + (ty - 128) * t;
        const light = 165 + 90 * random();
        stroke(context, px, py, px + 9 + 8 * random(), py + (random() - 0.5) * 26, 3.2, light);
      }
    }
  });
}

/** 広葉樹の葉の塊。 */
export function leafCluster(): THREE.Texture {
  return toTexture(LEAF_FILL, (context) => {
    const random = sequence(2);
    for (let i = 0; i < 420; i++) {
      const angle = random() * Math.PI * 2;
      const radius = Math.sqrt(random()) * 116;
      const light = 140 + 115 * random();
      context.fillStyle = `rgb(${light * 0.95}, ${light}, ${light * 0.68})`;
      context.beginPath();
      context.ellipse(128 + Math.cos(angle) * radius, 128 + Math.sin(angle) * radius, 10, 5.5, random() * Math.PI, 0, Math.PI * 2);
      context.fill();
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

  /** corners は uv (0,0) (1,0) (0,1) (1,1) の順。 */
  add(corners: THREE.Vector3[], center: THREE.Vector3, shade: number[]) {
    const first = this.position.length / 3;
    corners.forEach((corner, i) => {
      this.position.push(corner.x, corner.y, corner.z);
      // 板の向きではなく樹冠の中心から外向きの法線にして、塊としての陰影を出す
      const out = corner.clone().sub(center).normalize();
      out.y += 0.35;
      out.normalize();
      this.normal.push(out.x, out.y, out.z);
      this.uv.push(i % 2, i < 2 ? 0 : 1);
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

/** 高さ 1、根元が原点の針葉樹。枝を段状に垂らす。 */
export function conifer(whorls: number, branches: number): THREE.BufferGeometry {
  const cards = new Cards();
  const random = sequence(3);
  for (let w = 0; w < whorls; w++) {
    const t = w / whorls;
    const y = 0.16 + t * 0.74;
    const center = new THREE.Vector3(0, y - 0.1, 0);
    for (let b = 0; b < branches; b++) {
      const angle = ((b + random() * 0.6) / branches) * Math.PI * 2 + w * 2.4;
      const length = 0.34 * (1 - t * 0.75) * (0.8 + 0.4 * random());
      const width = length * (5.5 / branches);
      const out = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const side = new THREE.Vector3(-out.z, 0, out.x).multiplyScalar(width);
      const inner = new THREE.Vector3(0, y + length * 0.35, 0);
      const outer = out.clone().multiplyScalar(length).setY(y - length * 0.25);
      cards.add(
        [
          inner.clone().sub(side),
          outer.clone().sub(side),
          inner.clone().add(side),
          outer.clone().add(side),
        ],
        center,
        [0.5, 1.15, 0.5, 1.15],
      );
    }
  }
  // 梢は縦の板を十字に組む
  for (const [x, z] of [[0.07, 0], [0, 0.07]]) {
    cards.add(
      [
        new THREE.Vector3(-x, 0.8, -z),
        new THREE.Vector3(-x, 1.04, -z),
        new THREE.Vector3(x, 0.8, z),
        new THREE.Vector3(x, 1.04, z),
      ],
      new THREE.Vector3(0, 0.75, 0),
      [0.9, 1.2, 0.9, 1.2],
    );
  }
  return cards.build();
}

/** 高さ 1、根元が原点の広葉樹。葉の塊を球状に散らす。 */
export function broadleaf(count: number): THREE.BufferGeometry {
  const cards = new Cards();
  const random = sequence(4);
  const center = new THREE.Vector3(0, 0.55, 0);
  const size = 1.25 / Math.sqrt(count);
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const angle = i * 2.39996;
    const direction = new THREE.Vector3(Math.cos(angle) * Math.sqrt(1 - y * y), y, Math.sin(angle) * Math.sqrt(1 - y * y));
    const at = direction.clone().multiply(new THREE.Vector3(0.36, 0.32, 0.36)).multiplyScalar(0.6 + 0.5 * random()).add(center);
    const side = new THREE.Vector3(random() - 0.5, random() - 0.5, random() - 0.5).cross(direction).normalize().multiplyScalar(size * 0.6);
    const up = direction.clone().cross(side).normalize().multiplyScalar(size * 0.6);
    const shade = 0.75 + y * 0.45;
    cards.add(
      [
        at.clone().sub(side).sub(up),
        at.clone().add(side).sub(up),
        at.clone().sub(side).add(up),
        at.clone().add(side).add(up),
      ],
      center,
      [shade, shade, shade, shade],
    );
  }
  return cards.build();
}
