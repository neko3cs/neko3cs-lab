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

export function featherMaterial(): THREE.MeshLambertMaterial {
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
    ).replace(
      "#include <color_fragment>",
      // 下面は、羽根を透けた光だけで少し暗い
      "#include <color_fragment>\nif (!gl_FrontFacing) diffuseColor.rgb *= 0.72;",
    );
  };
  return material;
}
