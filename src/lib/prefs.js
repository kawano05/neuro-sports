// 設定。この端末に覚えておく。保存するのは初期値から変えたものだけ（あとで初期値を変えたとき、
// 選んでいない人にも効くように）。保存できない環境（プライベートウィンドウなど）では、閉じるまで覚える。
import { writable } from "svelte/store";

const KEY = "neuro-sports.prefs.v2";

export const DEFAULTS = Object.freeze({
  spinMs: 6000, // 野球: 円盤の1周
  atBats: 5, // 野球: 打つ数（0 は ずっと）
  sweepMs: 4600, // ボッチャ: ランプの1往復
  balls: 6, // ボッチャ: 投げる数
  cue: true, // ボッチャ: ジャックを向いたときの合図音
  volume: "mid", // small | mid | large
  speech: false, // 読み上げ
  scanFeedback: "none", // 光が移ったとき: none | tick（小さな音）| speak（ことばを読む）
  scanMs: 1600, // 光が移る間
});

export function loadPrefs() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) };
  } catch {
    return { ...DEFAULTS };
  }
}

export const prefs = writable(loadPrefs());

export function updatePrefs(patch) {
  prefs.update((old) => {
    const next = { ...old, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(Object.entries(next).filter(([k, v]) => v !== DEFAULTS[k]))));
    } catch {
      /* 保存できない環境 */
    }
    return next;
  });
}
