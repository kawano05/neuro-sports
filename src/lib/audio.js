// =====================================================================
// audio.js — 合図の音・効果音・読み上げ
//
// 大きさは neuro で測って決めたもの。合図（CUE）は声より少し小さく、はっきり聞こえる。
// 「耳の聞こえにくい子も多いので、パキッとした高い音に」（2026-10-21 の打ち合わせ）を受けて、
// 押しどきの「ポーン」は倍音を足す。前ぶれの「ピッ」は約9dB小さい純音。効果音は合図を覆わない大きさ。
// 強すぎる音は発作につながりうるので、大きさは支援者が3段で選ぶ。
// =====================================================================

import { get, writable } from "svelte/store";
import { prefs } from "./prefs.js";

const CUE = 0.4;
const EFFECT = 0.16;
const VOLUME = { small: 0.45, mid: 0.8, large: 1.15 };

let ctx = null;
let master = null;
let noise = null;
let bright = null;
let pressedAt = -Infinity;

/** 利用者の操作の中で呼ぶ（iPad は、操作のあとでないと音が出ない）。 */
export function unlock() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!ctx && AC) {
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    prefs.subscribe((p) => (master.gain.value = VOLUME[p.volume] ?? VOLUME.mid));
    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const harmonics = Float32Array.from([0, 1, 0.6, 0.4, 0.25, 0.15, 0.1]);
    bright = ctx.createPeriodicWave(new Float32Array(harmonics.length), harmonics);
  }
  if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
  pressedAt = performance.now();
}

/**
 * 音が出せるか。止まっているあいだ（iPad で別のアプリから戻ったあとなど）に予約すると、次に押したとき一度に鳴る。
 * 押した直後は、まだ動き出す途中でも鳴らす（その押しの音を落とさないため）。
 */
const awake = () => ctx && (ctx.state === "running" || performance.now() - pressedAt < 200);

/** いまから delay 秒後の、音の時計の時刻。 */
const after = (delay) => ctx.currentTime + Math.max(0, delay);

function tone(delay, frequency, gain, type = "sine", decay = 0.18) {
  if (!awake()) return;
  const at = after(delay);
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  if (type === "bright") osc.setPeriodicWave(bright);
  else osc.type = type;
  osc.frequency.value = frequency;
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + 0.004);
  env.gain.exponentialRampToValueAtTime(gain / 50, at + decay);
  env.gain.linearRampToValueAtTime(0, at + decay + 0.02);
  osc.connect(env).connect(master);
  osc.start(at);
  osc.stop(at + decay + 0.03);
}

function hiss(delay, duration, frequency, { gain = EFFECT, type = "bandpass", q = 1, sweepTo = frequency } = {}) {
  if (!awake()) return;
  const at = after(delay);
  const src = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const env = ctx.createGain();
  src.buffer = noise;
  src.loop = true;
  filter.type = type;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(frequency, at);
  filter.frequency.exponentialRampToValueAtTime(sweepTo, at + duration);
  env.gain.setValueAtTime(0.0001, at);
  env.gain.exponentialRampToValueAtTime(gain, at + Math.min(0.02, duration / 3));
  env.gain.exponentialRampToValueAtTime(0.0001, at + duration);
  src.connect(filter).connect(env).connect(master);
  src.start(at, Math.random() * 1.5);
  src.stop(at + duration + 0.02);
}

/** 合図。now は押しどきの「ポーン」、tick は前ぶれの「ピッ」。 */
export function cue(kind, delayMs) {
  if (kind === "now") tone(delayMs / 1000, 880, CUE, "bright");
  else tone(delayMs / 1000, 660, CUE * 0.36);
}

/** やさしい楽器の音（木琴に近い）。 */
export function chime(frequency, delay = 0) {
  tone(delay, frequency, EFFECT * 0.8, "triangle", 0.7);
  tone(delay, frequency * 4, EFFECT * 0.12, "sine", 0.12);
}

/** 歓声・拍手。 */
export function cheer(duration, delay = 0) {
  const claps = Math.floor(duration * 22);
  for (let i = 0; i < claps; i += 1) {
    const fade = 1 - i / claps;
    hiss(delay + (i / claps) * duration + Math.random() * 0.03, 0.05, 1500 + Math.random() * 1500, { gain: EFFECT * (0.35 + 0.4 * Math.random()) * fade, q: 0.9 });
  }
}

export function fanfare() {
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => chime(f, i * 0.13));
  cheer(1.4, 0.4);
}

/** 光が次のボタンへ移った「ピッ」。 */
export const scanTick = () => tone(0, 1320, EFFECT * 0.5, "triangle", 0.06);

// --- 野球 ---

export const swing = () => hiss(0, 0.16, 1200, { q: 0.7, sweepTo: 400 });

/** 打った音。芯に近い（sweet が 1 に近い）ほど長く響く。 */
export function batHit(sweet, delay) {
  hiss(delay, 0.03, 3200, { q: 1.5 });
  [[1860, 0.8], [2730, 0.5], [4120, 0.25]].forEach(([f, level]) => tone(delay, f, EFFECT * level, "sine", 0.2 + sweet * 0.4));
}

/** 飛んだボールが地面に落ちた「トン」。 */
export function land(delay) {
  tone(delay, 150, EFFECT * 0.7, "sine", 0.12);
  hiss(delay, 0.06, 520, { gain: EFFECT * 0.35, type: "lowpass", q: 0.7 });
}

// --- ボッチャ ---

/** ランプが止まった「カチッ」。 */
export function lock() {
  hiss(0, 0.05, 2400, { q: 2 });
  tone(0, 1200, EFFECT * 0.5, "triangle", 0.08);
}

export const rolling = (duration) => hiss(0.1, duration, 380, { gain: EFFECT * 0.55, type: "lowpass", q: 0.6 });

/** 玉どうしが当たった「コン」。 */
export function clack(delay) {
  tone(delay, 1500, EFFECT * 0.7, "triangle", 0.09);
  hiss(delay, 0.04, 2600, { q: 2 });
}

// --- 読み上げ ---

/** 画面の読み上げソフト（aria-live）にも渡す言葉。 */
export const announcement = writable("");

/** 声に出して読む。使えない環境では false。 */
export function speak(text) {
  const synth = globalThis.speechSynthesis;
  if (!synth) return false;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = "ja-JP";
  u.rate = 0.95;
  u.volume = Math.min(1, (VOLUME[get(prefs).volume] ?? VOLUME.mid) + 0.2);
  u.voice = synth.getVoices().find((v) => v.lang.startsWith("ja")) || null;
  synth.cancel();
  synth.speak(u);
  return true;
}

/** 結果などの知らせ。設定が「あり」のときだけ、声でも読む。 */
export function say(text) {
  announcement.set(text);
  if (get(prefs).speech) speak(text);
}
