// =====================================================================
// sounds.js — 効果音の波形を作る（音の機械に依存しない計算だけ）
//
// 機械の「ピー」に聞こえないよう、当たる音は、本物と同じ2つで組み立てる。
//   ring: 物の響き。高い響きほど早く消える
//   puff: 触れた瞬間の、ざっとした音。帯域を絞った雑音
// 波形はどれも、いちばん大きい所を 1 にそろえる。鳴らす大きさは audio.js が決める。
// =====================================================================

export const RATE = 44100;
const TAU = 2 * Math.PI;

const blank = (seconds) => new Float32Array(Math.round(seconds * RATE));

/** 減っていく響きを足す。[高さ Hz, 大きさ, 消える早さ 秒] の並び。 */
function ring(out, modes, at = 0) {
  const from = Math.round(at * RATE);
  for (const [freq, level, decay] of modes) {
    const r = Math.exp(-1 / (decay * RATE));
    const k = 2 * r * Math.cos((TAU * freq) / RATE);
    let y1 = level * Math.sin((TAU * freq) / RATE);
    let y2 = 0;
    for (let i = from + 1; i < out.length; i += 1) {
      out[i] += y1;
      [y1, y2] = [k * y1 - r * r * y2, y1];
    }
  }
  return out;
}

const valueAt = (v, t) => (typeof v === "function" ? v(t) : v);

/** 帯域を絞った雑音を足す。freq と level は、始まりからの秒数の関数にもできる。decay があれば、その秒数で消えていく。 */
function puff(out, { at = 0, seconds = out.length / RATE - at, freq, q = 0.8, level, decay = Infinity }) {
  const STEP = 32; // 高さと大きさは、32 点ごとに計算する
  const from = Math.round(at * RATE);
  const to = Math.min(out.length, from + Math.round(seconds * RATE));
  const loud = (t) => valueAt(level, t) * Math.exp(-t / decay);
  let low = 0;
  let band = 0;
  let g = 0;
  let gain = 0; // 0 から始めて、「プツッ」と鳴らないようにする
  let slope = 0;
  for (let i = from; i < to; i += 1) {
    if ((i - from) % STEP === 0) {
      const t = (i - from) / RATE;
      g = Math.tan((Math.PI * valueAt(freq, t)) / RATE);
      slope = (loud(t + STEP / RATE) - gain) / STEP;
    }
    gain += slope;
    // 状態変数フィルタ。高さが動いても、なめらかにつながる。
    const high = (Math.random() * 2 - 1 - (1 / q + g) * band - low) / (1 + g / q + g * g);
    const b = g * high + band;
    band = g * high + b;
    const l = g * b + low;
    low = g * b + l;
    out[i] += (b / q) * gain;
  }
  return out;
}

/** いちばん大きい所を 1 にし、終わりをなめらかに 0 にする。 */
function finish(...channels) {
  const top = Math.max(...channels.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
  const fade = Math.round(0.01 * RATE);
  for (const c of channels) for (let i = 0; i < c.length; i += 1) c[i] = (c[i] / top) * Math.min(1, (c.length - 1 - i) / fade);
  return channels;
}

const knock = (seconds, modes, puffs) => finish(puffs.reduce((out, [freq, level, decay]) => puff(out, { freq, level, decay }), ring(blank(seconds), modes)));

/** 拍手。ひとりずつ、手の音の高さ・速さ・場所・始まりと終わりがちがう。 */
function applause() {
  const seats = Array.from({ length: 5 }, () => blank(2.8)); // 左から右へ
  for (let person = 0; person < 55; person += 1) {
    const freq = 750 + Math.random() * 1500;
    const gap = 0.19 + Math.random() * 0.09;
    const end = 1.1 + Math.random() * 1.5;
    const near = 0.25 + 0.75 * Math.random() ** 2;
    for (let at = Math.random() * 0.55; at < end; at += gap * (0.92 + Math.random() * 0.16)) {
      const soft = Math.min(1, 0.4 + at) * Math.min(1, (end - at) * 2 + 0.25);
      puff(seats[person % seats.length], { at, seconds: 0.05, freq: freq * (0.95 + Math.random() * 0.1), q: 1.6, level: near * soft * (0.8 + Math.random() * 0.4), decay: 0.006 + Math.random() * 0.004 });
    }
  }
  const side = (gains) => seats[0].map((_, i) => gains.reduce((sum, k, seat) => sum + k * seats[seat][i], 0));
  return finish(side([0.95, 0.85, 0.7, 0.5, 0.3]), side([0.3, 0.5, 0.7, 0.85, 0.95]));
}

/** 客席のどよめき「わあっ」。声の高さのあたりの雑音が、ふくらんで引いていく。 */
function roar() {
  const side = () => {
    const out = blank(2.6);
    const phase = Math.random() * TAU;
    const swell = (t) => Math.sin(Math.PI * Math.min(1, t / 2.6) ** 0.55) ** 1.5 * (1 + 0.12 * Math.sin(TAU * 2.3 * t + phase) + 0.08 * Math.sin(TAU * 3.7 * t));
    puff(out, { freq: (t) => 560 + 170 * swell(t), q: 1.8, level: swell });
    puff(out, { freq: (t) => 1050 + 200 * swell(t), q: 2.2, level: (t) => 0.5 * swell(t) });
    return puff(out, { freq: 2600, q: 1.2, level: (t) => 0.12 * swell(t) });
  };
  return finish(side(), side());
}

/** 玉が転がる音。くり返して使えるよう、終わりを始まりへ重ねる。 */
function rumble() {
  const seconds = 2;
  const long = blank(seconds + 0.25);
  // 1周で2回、少しだけ強くなる（玉の縫い目）。
  const turn = (t) => 1 + 0.22 * Math.sin(TAU * 4 * t) + 0.12 * Math.sin(TAU * 8 * t + 1);
  puff(long, { freq: 210, q: 0.7, level: turn });
  puff(long, { freq: 520, q: 0.7, level: (t) => 0.4 * turn(t) });
  const out = long.slice(0, seconds * RATE);
  const over = long.length - out.length;
  for (let i = 0; i < over; i += 1) {
    const k = i / over;
    out[i] = out[i] * Math.sqrt(k) + long[out.length + i] * Math.sqrt(1 - k);
  }
  const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  return [out.map((v) => v / top)];
}

/** 部屋の響き。高い音ほど早く消える。 */
function room() {
  const side = () => {
    const out = blank(0.95);
    for (const [freq, level, decay] of [[350, 1, 0.17], [1100, 0.9, 0.14], [3200, 0.6, 0.075]]) puff(out, { at: 0.011, freq, q: 0.6, level, decay });
    return out;
  };
  return finish(side(), side());
}

/** 名前ごとに、チャンネルの並び（1つか2つ）を作る。 */
export const SOUNDS = {
  room,
  // 木琴。長さのちがう響きが3つ（元の高さ・約4倍・約10倍）と、ばちの当たる音。
  bar: () => knock(1.5, [[523.25, 1, 0.3], [524.1, 0.35, 0.36], [2056, 0.3, 0.07], [4950, 0.1, 0.022]], [[900, 0.35, 0.005]]),
  // バットの芯に当たった「カーン」と、外れた「ボコッ」。
  crack: () => knock(0.4, [[575, 0.35, 0.03], [1180, 0.8, 0.034], [1730, 0.45, 0.028], [2290, 0.5, 0.024], [3380, 0.25, 0.014]], [[1500, 1.1, 0.008], [3600, 0.9, 0.004]]),
  thock: () => knock(0.4, [[168, 0.7, 0.045], [430, 0.7, 0.028], [760, 0.5, 0.018], [1180, 0.25, 0.012]], [[800, 0.8, 0.007]]),
  // 振ったバットが風を切る音。いちばん速いとき（0.12 秒）に、いちばん高く大きい。
  whoosh: () => {
    const speed = (t) => (t < 0.12 ? t / 0.12 : Math.max(0, 1 - (t - 0.12) / 0.2));
    const out = puff(blank(0.33), { freq: (t) => 260 + 700 * speed(t), q: 1.3, level: (t) => speed(t) ** 2.2 });
    return finish(puff(out, { freq: (t) => 700 + 1500 * speed(t), q: 0.9, level: (t) => 0.3 * speed(t) ** 3 }));
  },
  // ボールが芝に落ちた「トサッ」。
  turf: () => knock(0.3, [[92, 0.8, 0.04], [190, 0.6, 0.026]], [[380, 1, 0.022], [1300, 0.35, 0.014]]),
  // ランプが止まった、木の「コッ」。
  latch: () => knock(0.2, [[430, 0.5, 0.02], [980, 0.9, 0.013], [2150, 0.4, 0.007]], [[2400, 0.5, 0.003]]),
  // 玉がランプから床へ移った「コトッ」。
  drop: () => knock(0.25, [[150, 0.8, 0.032], [330, 0.6, 0.02], [610, 0.25, 0.012]], [[500, 0.6, 0.01]]),
  // 革の玉どうしが当たった「コツッ」。
  clack: () => knock(0.2, [[520, 0.7, 0.016], [1010, 0.9, 0.012], [1680, 0.4, 0.007]], [[700, 0.5, 0.009], [2000, 0.6, 0.003]]),
  rumble,
  applause,
  roar,
};
