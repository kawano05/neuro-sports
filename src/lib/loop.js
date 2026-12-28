// 遊びの画面を、描画のコマごとに進める。
import { onMount } from "svelte";

/** @param {(now:number) => void} step */
export function gameLoop(step) {
  onMount(() => {
    let raf = requestAnimationFrame(function frame() {
      step(performance.now());
      raf = requestAnimationFrame(frame);
    });
    return () => cancelAnimationFrame(raf);
  });
}
