# three-js-flyover

Three.js だけで、寺のある山あいを白鷺と飛ぶ映像をコードから生成する試作です。外部の 3D モデルや画像は使っていません。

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
| `src/terrain.ts` | 地形と川床の生成、日なた・日陰の事前計算 |
| `src/atmosphere.ts` | 空と流れる雲、低い場所ほど濃くなる霧 |
| `src/water.ts` | 周囲の映り込みと波のある水面 |
| `src/foliage.ts` | 葉のテクスチャと木の形状の生成 |
| `src/forest.ts` | `InstancedMesh` による配置、距離に応じた切り替え |
| `src/sun.ts` | 太陽光と影 |
| `src/post.ts` | bloom と色調整 |
| `src/temple.ts` | 本堂・三重塔・門の形状生成 |
| `src/bird.ts` | カメラの前を飛ぶ白鷺と羽ばたき |
| `src/feathers.ts` | 羽根のテクスチャと、翼・尾の形状 |
| `src/director.ts` | カメラと鳥の動き、飛び込みの演出 |
| `src/underwater.ts` | 水中から見た水面、光の筋、川底 |
| `src/fish.ts` | 魚の形状と群れ |
| `src/splash.ts` | 水しぶき、波紋、泡 |
| `src/main.ts` | 描画の初期化とループ |

地形や木は、ページを開くたびにブラウザ内で生成します。乱数を使わないため、毎回同じ景色になります。
