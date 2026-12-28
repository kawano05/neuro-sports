// =====================================================================
// audio.js — 効果音・読み上げ
//
// 音の波形は sounds.js が作る。ここでは、鳴らす時刻・大きさ・部屋の響きを決める。
// 強すぎる音は発作につながりうるので、大きさは支援者が3段で選ぶ。
// =====================================================================

import { get, writable } from "svelte/store";
import { prefs } from "./prefs.js";
import { RATE, SOUNDS } from "./sounds.js";

const VOLUME = { small: 0.45, mid: 0.8, large: 1.15 };

let ctx = null;
let master = null;
let room = null;
let pressedAt = -Infinity;

const buffers = {};
function bufferOf(name) {
  if (!buffers[name]) {
    const channels = SOUNDS[name]();
    // 部屋の響きは、音の機械と同じ細かさでないと使えない。
    buffers[name] = new AudioBuffer({ length: channels[0].length, numberOfChannels: channels.length, sampleRate: name === "room" ? ctx.sampleRate : RATE });
    channels.forEach((c, i) => buffers[name].copyToChannel(c, i));
  }
  return buffers[name];
}

/** 利用者の操作の中で呼ぶ（iPad は、操作のあとでないと音が出ない）。 */
export function unlock() {
  const AC = globalThis.AudioContext || globalThis.webkitAudioContext;
  if (!ctx && AC) {
    ctx = new AC();
    master = ctx.createGain();
    master.connect(ctx.destination);
    prefs.subscribe((p) => (master.gain.value = VOLUME[p.volume] ?? VOLUME.mid));
    room = ctx.createConvolver();
    room.buffer = bufferOf("room");
    room.connect(master);
    // 遊んでいる途中で画面が止まらないよう、波形は先に1つずつ作っておく。
    Object.keys(SOUNDS).forEach((name, i) => setTimeout(bufferOf, 60 * i, name));
  }
  if (ctx && ctx.state !== "running") ctx.resume().catch(() => {});
  pressedAt = performance.now();
}

/**
 * 音が出せるか。止まっているあいだ（iPad で別のアプリから戻ったあとなど）に予約すると、次に押したとき一度に鳴る。
 * 押した直後は、まだ動き出す途中でも鳴らす（その押しの音を落とさないため）。
 */
const awake = () => ctx && (ctx.state === "running" || performance.now() - pressedAt < 200);

/** 毎回まったく同じ音にならないよう、少しだけ変える。 */
const vary = (amount) => 1 + (Math.random() * 2 - 1) * amount;

/** いまから delay 秒後に鳴らす。echo は部屋の響きの量。shape で、鳴っているあいだの速さと大きさを動かせる。 */
function play(name, gain, { delay = 0, rate = vary(0.03), echo = 0.2, shape } = {}) {
  if (!awake()) return;
  const at = ctx.currentTime + Math.max(0, delay);
  const src = ctx.createBufferSource();
  const env = ctx.createGain();
  const send = ctx.createGain();
  src.buffer = bufferOf(name);
  src.playbackRate.value = rate;
  env.gain.value = gain;
  send.gain.value = echo;
  src.connect(env).connect(master);
  env.connect(send).connect(room);
  src.start(at);
  shape?.(src, env.gain, at);
}

/** 木琴。semitones は、まんなかのドからの高さ（1オクターブが 12）。 */
const note = (semitones, delay = 0, gain = 0.14) => play("bar", gain, { delay, rate: 2 ** (semitones / 12), echo: 0.35 });
const CHORD = [0, 4, 7, 12]; // ド・ミ・ソ・ド

export function fanfare() {
  CHORD.forEach((n, i) => note(n, i * 0.13));
  [0, 4, 7].forEach((n) => note(n, 0.39, 0.08));
  play("applause", 0.2, { delay: 0.5 });
}

/** 光が次のボタンへ移った「コッ」。 */
export const scanTick = () => play("latch", 0.12, { rate: 1.3 });

// --- 野球 ---

/** 結果の音。良い結果ほど、音がふえる。ホームランは歓声。 */
export function result(n) {
  if (n === 4) {
    play("roar", 0.16);
    play("applause", 0.22, { delay: 0.25 });
  } else if (n > 0) CHORD.slice(0, n + 1).forEach((s, i) => note(s, i * 0.1));
  else note(-8, 0, 0.1);
}

export const swing = () => play("whoosh", 0.14, { echo: 0.05 });

/** 打った音。芯に近い（sweet が 1 に近い）ほど「カーン」、外れるほど「ボコッ」。 */
export function batHit(sweet, delay) {
  play("crack", 0.15 + 0.5 * sweet, { delay, echo: 0.35 });
  play("thock", 0.5 - 0.35 * sweet, { delay });
}

/** 飛んだボールが芝に落ちた「トサッ」。 */
export const land = (delay) => play("turf", 0.22, { delay, echo: 0.1 });

// --- ボッチャ ---

/** ランプが止まった「コッ」。 */
export const lock = () => play("latch", 0.3);

/** 玉がランプを下り（drop 秒）、床を転がって止まるまで（roll 秒）。音の高さと大きさは、玉の速さに合わせる。 */
export function rolling(drop, roll) {
  play("rumble", 0, {
    echo: 0.1,
    shape(src, gain, at) {
      src.loop = true;
      src.playbackRate.setValueAtTime(0.3, at);
      src.playbackRate.linearRampToValueAtTime(1, at + drop);
      src.playbackRate.linearRampToValueAtTime(0.3, at + drop + roll);
      gain.setValueAtTime(0, at);
      gain.linearRampToValueAtTime(0.11, at + drop);
      gain.linearRampToValueAtTime(0, at + drop + roll);
      src.stop(at + drop + roll);
    },
  });
  play("drop", 0.2, { delay: drop });
}

/** 玉どうしが当たった「コツッ」。power は当たりの強さ（0〜1）。 */
export const clack = (delay, power) => play("clack", 0.55 * Math.min(1, Math.sqrt(power * 2)), { delay, rate: vary(0.06) });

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
