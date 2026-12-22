function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

export const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function smoothstep(from: number, to: number, v: number): number {
  const t = clamp01((v - from) / (to - from));
  return t * t * (3 - 2 * t);
}

/** 0〜1 の値ノイズ。同じ座標には常に同じ値を返す。 */
export function noise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smoothstep(0, 1, x - ix);
  const fy = smoothstep(0, 1, y - iy);
  const top = hash(ix, iy) + (hash(ix + 1, iy) - hash(ix, iy)) * fx;
  const bottom = hash(ix, iy + 1) + (hash(ix + 1, iy + 1) - hash(ix, iy + 1)) * fx;
  return top + (bottom - top) * fy;
}

export function fbm(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amplitude = 0.5;
  for (let i = 0; i < octaves; i++) {
    sum += noise(x, y) * amplitude;
    // 格子の向きが揃って筋に見えないよう、回転しながら周波数を上げる
    [x, y] = [1.6 * x + 1.2 * y, 1.6 * y - 1.2 * x];
    amplitude *= 0.5;
  }
  return sum;
}

/** 尾根が鋭くなるノイズ。 */
export function ridged(x: number, y: number, octaves: number): number {
  let sum = 0;
  let amplitude = 0.5;
  for (let i = 0; i < octaves; i++) {
    const n = 1 - Math.abs(noise(x, y) * 2 - 1);
    sum += n * n * amplitude;
    [x, y] = [1.6 * x + 1.2 * y, 1.6 * y - 1.2 * x];
    amplitude *= 0.5;
  }
  return sum;
}
