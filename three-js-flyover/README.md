# three-js-flyover

Three.js だけで、寺のある山あいを白鷺と飛ぶ映像をコードから生成する試作です。外部の 3D モデルや画像は使っていません。

## 実行方法

```bash
pnpm install
```

```bash
pnpm dev
```

Space キーで一時停止と再開ができます。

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
| `src/flight.ts` | 谷を一周するカメラ経路 |
| `src/main.ts` | 描画の初期化とループ |

地形や木は、ページを開くたびにブラウザ内で生成します。乱数を使わないため、毎回同じ景色になります。
