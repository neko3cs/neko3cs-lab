# three-js-flyover

Three.js だけで、寺のある山あいを白鷺と飛ぶ映像をコードから生成する試作です。外部の 3D モデルや画像は使っていません。

公開先: https://neko3cs.github.io/neko3cs-lab/three-js-flyover/

`main` に変更が入ると、`.github/workflows/pages.yml` が GitHub Pages へ公開します。

## 実行方法

```bash
pnpm install
```

```bash
pnpm dev
```

30 秒でループする 16:9 の映像です。寺を望みながら飛ぶ白鷺が川に飛び込み、水中で魚を捕まえて飛び立ちます。

Space キーで一時停止と再開、下の再生バーで場面の移動ができます。URL に `?t=12` のように指定するとその秒数から再生し、`?t=12&pause` は止めた状態で開きます。

## 構成

| ファイル | 内容 |
| --- | --- |
| `src/noise.ts` | 地形や配置に使うノイズ関数 |
| `src/bake.ts` | シェーダーで描いた絵をテクスチャにする処理 |
| `src/surfaces.ts` | 岩・土・砂利・さざ波の質感 |
| `src/terrain.ts` | 地形と川床の生成、地面の質感、日なた・日陰の事前計算 |
| `src/atmosphere.ts` | 厚みのある雲と空、遠くほど青く霞む空気 |
| `src/water.ts` | 映り込みと波のある水面、浅瀬で透ける川底 |
| `src/foliage.ts` | 葉のテクスチャと木の形状の生成 |
| `src/forest.ts` | `InstancedMesh` による配置、距離に応じた切り替え(遠景は木を写した板) |
| `src/stones.ts` | 川岸と川底の石 |
| `src/sun.ts` | 太陽光と影 |
| `src/camera-pass.ts` | 奥行きを使った接地の陰影、谷の霧、動きのぶれ |
| `src/post.ts` | bloom、色調整、レンズとフィルムの質感 |
| `src/temple.ts` | 本堂・三重塔・門の形状生成 |
| `src/bird.ts` | カメラの前を飛ぶ白鷺と羽ばたき |
| `src/loft.ts` | 断面をつないで鳥や魚の胴体を作る処理 |
| `src/wing.ts` | しなって羽ばたく翼と尾の形状 |
| `src/feathers.ts` | 羽根のテクスチャと材質 |
| `src/director.ts` | カメラと鳥の動き、飛び込みの演出 |
| `src/underwater.ts` | 水中から見た水面、光の筋、川底 |
| `src/fish.ts` | 魚の形状と、群れの泳ぎの計算 |
| `src/splash.ts` | 水しぶき、波紋、泡 |
| `src/main.ts` | 描画の初期化とループ |

地形や木は、ページを開くたびにブラウザ内で生成します。乱数を使わないため、毎回同じ景色になります。
