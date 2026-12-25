// =====================================================================
// scan.js — 選ぶ画面で、ボタンを順に光らせて、スイッチ1回で選ぶ（オートスキャン）
//
// - 出てすぐの押しは捨てる（打った勢いで選んでしまわないように）。
// - ボタンはタップでも、そのまま押せる。
// - 設定の画面が開いているあいだは、光を止める。
// - 光が移ったときの合図（小さな音・ことばを読む）は設定で足せる。最初の1つでは鳴らさない。
// =====================================================================

import { get, writable } from "svelte/store";
import { prefs } from "./prefs.js";
import * as audio from "./audio.js";

export const SCAN_RANGE = { slow: 3200, fast: 1200 };
const GUARD_MS = 700;

/** いま選んでいる最中か（「おす」ボタンの言葉を「えらぶ」にする）。 */
export const scanning = writable(false);

let current = null;

function labelOf(button) {
  const copy = button.cloneNode(true);
  copy.querySelectorAll("rt").forEach((e) => e.remove());
  return copy.textContent.trim();
}

function announce(button) {
  const mode = get(prefs).scanFeedback;
  if (mode === "none") return;
  // ほかの読み上げ（結果など）の最中は、消さないように音だけにする。
  if (mode === "speak" && !globalThis.speechSynthesis?.speaking && audio.speak(labelOf(button))) return;
  audio.scanTick();
}

/** Svelte の use: で、選ぶボタンの入れ物に付ける。 */
export function scanGroup(node) {
  const buttons = [...node.querySelectorAll("button")];
  const since = performance.now();
  let index = 0;
  let timer = 0;

  const show = () => buttons.forEach((b, i) => b.classList.toggle("scan-focus", i === index));
  const schedule = () => {
    timer = setTimeout(() => {
      if (!document.querySelector('[aria-modal="true"]')) {
        index = (index + 1) % buttons.length;
        show();
        announce(buttons[index]);
      }
      schedule();
    }, get(prefs).scanMs);
  };

  const select = (t) => t - since >= GUARD_MS && buttons[index].click();
  current = select;
  scanning.set(true);
  show();
  schedule();
  return {
    destroy() {
      clearTimeout(timer);
      if (current !== select) return; // もう次の選ぶ画面が出ている
      current = null;
      scanning.set(false);
    },
  };
}

/** スイッチが押された。選ぶ画面が出ていれば、光っているボタンを押して true。 */
export function scanSelect(t) {
  if (!current) return false;
  current(t);
  return true;
}
