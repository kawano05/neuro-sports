// 遊びの画面を、描画のコマごとに進める。合図の音は少し先まで見て予約する（コマの間に来ても、ずれずに鳴る）。
import { onMount } from "svelte";
import { get } from "svelte/store";
import { prefs } from "./prefs.js";
import * as audio from "./audio.js";

const AHEAD_MS = 120;

/**
 * @param {(now:number) => void} step
 * @param {(from:number, to:number) => Array<{kind:"tick"|"now", at:number}>} cues
 */
export function gameLoop(step, cues) {
  onMount(() => {
    let raf = 0;
    let booked = 0;
    const frame = () => {
      const now = performance.now();
      step(now);
      if (get(prefs).cue) for (const { kind, at } of cues(Math.max(booked, now), now + AHEAD_MS)) audio.cue(kind, at - now);
      booked = now + AHEAD_MS;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  });
}
