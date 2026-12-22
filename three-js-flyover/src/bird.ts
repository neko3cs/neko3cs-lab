import * as THREE from "three";

/** 翼の 1 区画を、前縁と後縁の点列から作る。右の翼は +x へ伸びる。 */
function wingPanel(leading: [number, number][], trailing: [number, number][], side: number, material: THREE.Material) {
  const position: number[] = [];
  for (let i = 0; i < leading.length - 1; i++) {
    const [a, b, c, d] = [leading[i], trailing[i], leading[i + 1], trailing[i + 1]];
    for (const [x, z] of [a, b, c, c, b, d]) position.push(x * side, 0, z);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, material);
}

function wing(side: number, material: THREE.Material) {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.16, 0.08, 0);
  const elbow = new THREE.Group();
  elbow.position.x = side * 0.85;
  shoulder.add(
    wingPanel([[0, 0.3], [0.45, 0.38], [0.85, 0.32]], [[0, -0.35], [0.45, -0.42], [0.85, -0.36]], side, material),
    elbow,
  );
  // 先端の後縁はぎざぎざにして、風切羽を表す
  elbow.add(
    wingPanel(
      [[0, 0.32], [0.2, 0.3], [0.4, 0.26], [0.6, 0.18], [0.8, 0.08], [1, -0.04], [1.18, -0.2]],
      [[0, -0.36], [0.2, -0.26], [0.4, -0.38], [0.6, -0.24], [0.8, -0.36], [1, -0.22], [1.2, -0.32]],
      side,
      material,
    ),
  );
  return { side, shoulder, elbow };
}

function ellipsoid(x: number, y: number, z: number, material: THREE.Material) {
  return new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).scale(x, y, z), material);
}

/** カメラの少し前を飛ぶ白鷺。 */
export function createBird() {
  const white = new THREE.MeshLambertMaterial({ color: 0xe9ebee, emissive: 0x2a2e35, side: THREE.DoubleSide });
  const yellow = new THREE.MeshLambertMaterial({ color: 0xc79a30 });
  const dark = new THREE.MeshLambertMaterial({ color: 0x1b1a18 });

  const bird = new THREE.Group();
  const body = ellipsoid(0.2, 0.18, 0.55, white);

  const neck = new THREE.Mesh(
    new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, 0.02, 0.4),
        new THREE.Vector3(0, -0.04, 0.65),
        new THREE.Vector3(0, 0.12, 0.82),
        new THREE.Vector3(0, 0.18, 1.02),
      ]),
      20,
      0.065,
      8,
    ),
    white,
  );
  const head = ellipsoid(0.085, 0.085, 0.13, white);
  head.position.set(0, 0.19, 1.07);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.34, 8).rotateX(Math.PI / 2), yellow);
  beak.position.set(0, 0.17, 1.33);

  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.45, 8).scale(1, 0.35, 1).rotateX(-Math.PI / 2), white);
  tail.position.z = -0.66;

  for (const x of [-0.06, 0.06]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.85, 6).rotateX(Math.PI / 2), dark);
    leg.position.set(x, -0.1, -0.85);
    bird.add(leg);
  }

  const wings = [wing(1, white), wing(-1, white)];
  bird.add(body, neck, head, beak, tail, ...wings.map((w) => w.shoulder));
  bird.scale.setScalar(1.5);

  const offset = new THREE.Vector3();
  const heading = new THREE.Vector3();

  return {
    object: bird,
    update(camera: THREE.Camera, seconds: number) {
      // 数秒ごとに羽ばたきと滑空を切り替える
      const effort = 0.25 + 0.75 * THREE.MathUtils.smoothstep(Math.sin(seconds * 0.7), -0.5, 0.3);
      const phase = seconds * Math.PI * 2 * 1.4;
      for (const { side, shoulder, elbow } of wings) {
        shoulder.rotation.z = side * (0.1 + 0.55 * effort * Math.sin(phase));
        elbow.rotation.z = side * (-0.05 + 0.5 * effort * Math.sin(phase - 1.1));
      }

      offset.set(1.6 + 1.4 * Math.sin(seconds * 0.23), -2.4 + 0.6 * Math.sin(seconds * 0.41) - 0.12 * effort * Math.sin(phase), -15);
      bird.position.copy(camera.localToWorld(offset));
      camera.getWorldDirection(heading).setY(0).normalize();
      bird.lookAt(heading.add(bird.position));
      bird.rotateZ(0.12 * Math.sin(seconds * 0.23 + 1.3));
    },
  };
}
