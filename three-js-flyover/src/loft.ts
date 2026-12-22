import * as THREE from "three";

/** 断面 1 つ。z の位置、中心の高さ、横と縦の半径。 */
export type Section = [z: number, y: number, rx: number, ry: number];

/** 断面をなめらかにつないだ胴体を作る。 */
export function loft(sections: Section[], rings: number, sides: number): THREE.BufferGeometry {
  const spine = new THREE.CatmullRomCurve3(sections.map(([z, y]) => new THREE.Vector3(0, y, z)));
  const girth = new THREE.CatmullRomCurve3(sections.map(([, , rx, ry]) => new THREE.Vector3(rx, ry, 0)));
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const center = spine.getPoint(i / rings);
    const tangent = spine.getTangent(i / rings);
    const { x: rx, y: ry } = girth.getPoint(i / rings);
    for (let j = 0; j <= sides; j++) {
      const angle = (j / sides) * Math.PI * 2;
      const up = Math.sin(angle) * Math.max(ry, 0.001);
      position.push(Math.cos(angle) * Math.max(rx, 0.001), center.y + up * tangent.z, center.z - up * tangent.y);
      uv.push(j / sides, i / rings);
      if (i < rings && j < sides) {
        const k = i * (sides + 1) + j;
        index.push(k, k + 1, k + sides + 1, k + sides + 1, k + 1, k + sides + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  // 1 周して重なる継ぎ目の法線を揃える
  const normal = geometry.getAttribute("normal");
  const n = new THREE.Vector3();
  const m = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    const a = i * (sides + 1);
    n.fromBufferAttribute(normal, a).add(m.fromBufferAttribute(normal, a + sides)).normalize();
    normal.setXYZ(a, n.x, n.y, n.z);
    normal.setXYZ(a + sides, n.x, n.y, n.z);
  }
  return geometry;
}
