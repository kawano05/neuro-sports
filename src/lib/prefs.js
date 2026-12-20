// この端末に覚えておくこと（名前・読み上げ・音の大きさ・ホストのときの設定）。
// 保存できない環境（プライベートウィンドウなど）でも動くように、すべて try で包む。

const KEY = "neuro-sports.prefs.v1";
const ID_KEY = "neuro-sports.client.v1";

export const DEFAULT_PREFS = Object.freeze({
  name: "",
  role: "play",
  speech: false, // 試合の読み上げ（「◯さんの ばん」「あかの かち」など）。はじめは なし
  volume: "mid", // small | mid | large
  scanMs: 1600, // 選ぶ画面で、ボタンの光が移る間（lib/scan.js）
  scanFeedback: "none", // 光が移ったときの合図: none（光だけ。はじめはこれ）| tick（小さな音）| speak（ことばを読む）
  settings: null,
});

/**
 * 保存の形の版。保存するのは、この端末で選んだもの（と、ホストの設定）だけ。
 * 1: はじめの初期値もまとめて保存していた。そのため、合図（scanFeedback）と読み上げ（speech）が、
 *    選んでいなくても初期値（speak・あり）で残っている。
 * 2（2026-12-20）: 合図の初期を none にした。1 の合図は捨てる。
 * 3（2026-12-20）: 試合の読み上げの初期を なし にした。2 までの読み上げは捨てる
 *    （2 には、1 から引き継いだ「あり」が残っているため）。
 */
const PREFS_VERSION = 3;

function migrate(saved) {
  if (!saved || typeof saved !== "object" || Array.isArray(saved)) return {};
  const v = saved.v ?? 1;
  const next = { ...saved };
  if (v < 2) delete next.scanFeedback;
  if (v < 3) delete next.speech;
  return next;
}

/** 保存できない環境（プライベートウィンドウなど）では、ここに覚える（タブを閉じるまで）。 */
let memory = null;

function readSaved() {
  if (memory) return memory;
  try {
    const raw = localStorage.getItem(KEY);
    return migrate(raw ? JSON.parse(raw) : {});
  } catch {
    return {};
  }
}

export function loadPrefs() {
  const { v: _v, ...saved } = readSaved();
  return { ...DEFAULT_PREFS, ...saved };
}

export function savePrefs(patch) {
  const next = { ...readSaved(), ...patch, v: PREFS_VERSION };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    memory = null;
  } catch {
    memory = next;
  }
  const { v: _v, ...saved } = next;
  return { ...DEFAULT_PREFS, ...saved };
}

let memoryId = null;

/**
 * この端末（タブ）の id。タブごとに別にする（sessionStorage）。
 * 読み直しても同じ id なので、つなぎ直したときに同じ人として戻れる。
 */
export function clientId() {
  if (memoryId) return memoryId;
  const fresh = () => `p${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
  try {
    let id = sessionStorage.getItem(ID_KEY);
    if (!id) {
      id = fresh();
      sessionStorage.setItem(ID_KEY, id);
    }
    memoryId = id;
  } catch {
    memoryId = fresh();
  }
  return memoryId;
}

const TOKEN_KEY = (code) => `neuro-sports.token.${code}`;

/**
 * 入り直しの札（ホストが渡す秘密の文字列）。部屋ごとに、このタブにだけ覚えておく。
 * id はほかの人にも見えるので、id では入り直せない（なりすましを防ぐ）。
 */
export function loadRoomToken(code) {
  try {
    return sessionStorage.getItem(TOKEN_KEY(code)) || null;
  } catch {
    return null;
  }
}

export function saveRoomToken(code, token) {
  try {
    if (token) sessionStorage.setItem(TOKEN_KEY(code), token);
    else sessionStorage.removeItem(TOKEN_KEY(code));
  } catch {
    /* 保存できない環境 */
  }
}
