<script>
  // =====================================================================
  // ボッチャの画面。決まりは lib/boccia.js。
  // 手前の回転台に乗ったランプが首を振り、押すと止まって、玉が下りて転がる。
  // 横長の画面では、コートを横にして（投げる人が左）、玉を大きく見せる。
  // =====================================================================
  import { get } from "svelte/store";
  import { prefs } from "../lib/prefs.js";
  import * as audio from "../lib/audio.js";
  import { gameLoop } from "../lib/loop.js";
  import {
    AIM_MAX, BALL_R, COURT, DROP_MS, FPS, JACK_R, RAMP, TURNTABLE as T,
    aimAt, configure, frameAt, fromTable, newGame, press as release, tick,
  } from "../lib/boccia.js";
  import EndCard from "./EndCard.svelte";

  let { onAgain, onBack } = $props();

  let now = $state(performance.now());
  let g = $state.raw(newGame(performance.now(), get(prefs)));

  gameLoop((t) => {
    now = t;
    const next = tick(configure(g, t, $prefs), t);
    if (next.phase === "end" && g.phase !== "end") {
      audio.fanfare();
      audio.say("ぜんぶ なげたよ");
    }
    g = next;
  });

  export function press(t) {
    const next = release(g, t);
    if (next === g) return;
    g = next;
    audio.lock();
    audio.rolling(DROP_MS / 1000, g.roll.durationMs / 1000);
    g.roll.hits.forEach(({ at, power }) => audio.clack(DROP_MS / 1000 + at, power));
  }

  const angle = $derived(g.phase === "aim" ? aimAt(now, g.aimT0, g.period) : g.angle);
  /** 玉を放してからの時間を、ランプを下りる割合（0〜1）にしたもの。 */
  const drop = $derived(g.phase === "roll" ? Math.min(1, Math.max(0, (now - g.releasedAt) / DROP_MS)) : 0);
  const onRamp = $derived(g.phase === "aim" || (g.phase === "roll" && drop < 1));
  const court = $derived(
    g.phase === "roll" && drop === 1 ? frameAt(g.roll.frames, ((now - g.releasedAt - DROP_MS) / 1000) * FPS) : [g.jack, ...g.balls]
  );
  const left = $derived(g.total - (g.phase === "aim" ? g.balls.length : g.balls.length + (g.phase === "roll" ? 1 : 0)));

  let w = $state(1);
  let h = $state(1);
  const wide = $derived(w > h * 1.05);
  /** 描く範囲の手前の端。縦長の画面では、残りの玉の札にジャックが隠れないよう、奥の余白を広くとる。 */
  const NEAR = T.y + 145;
  const TICKS = Array.from({ length: 9 }, (_, i) => (i / 4 - 1) * AIM_MAX);
</script>

{#snippet ball({ x, y })}
  <g transform={`translate(${x} ${y})`}>
    <circle r={BALL_R - 2} fill="#E0302D" stroke="#1A1A1A" stroke-width="5" />
    <circle cx="-7" cy="-8" r="6" fill="#FFFFFF" opacity="0.45" />
  </g>
{/snippet}

<div class="boccia" bind:clientWidth={w} bind:clientHeight={h}>
  <svg viewBox={wide ? `${-NEAR} -30 ${NEAR + 30} 660` : `-30 -85 660 ${NEAR + 85}`} aria-hidden="true">
    <g transform={wide ? "rotate(90)" : ""}>
      <!-- 床とコート -->
      <rect x="-1000" y="-1000" width="2600" height="3200" fill="#9FB7C9" />
      <rect y={COURT.h} width={COURT.w} height="260" fill="#BCD0E0" stroke="#FFFFFF" stroke-width="8" />
      <rect width={COURT.w} height={COURT.h} fill="#D6E6F2" stroke="#FFFFFF" stroke-width="8" />
      <path d={`M278 ${COURT.h / 2 - 22} l44 44 m0 -44 l-44 44`} stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" />

      <!-- 回転台と目盛り -->
      <circle cx={T.x} cy={T.y} r="108" fill="#455A64" stroke="#1A1A1A" stroke-width="6" />
      {#each TICKS as a}
        {@const p = fromTable(82, a)}
        {@const q = fromTable(102, a)}
        <line x1={p.x} y1={p.y} x2={q.x} y2={q.y} stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" />
      {/each}

      <!-- ランプと、そこを下りる玉（止まった所から、だんだん速く） -->
      <g transform={`translate(${T.x} ${T.y}) rotate(${angle})`}>
        <rect x="-36" y={-RAMP.exit - 10} width="72" height={RAMP.exit + 140} rx="10" fill="#E7B56A" stroke="#1A1A1A" stroke-width="6" />
        <path d={`M-32 ${-RAMP.exit - 4} V126 M32 ${-RAMP.exit - 4} V126`} stroke="#8C5A2B" stroke-width="8" stroke-linecap="round" />
        <path d={`M0 ${-RAMP.exit - 40} l-16 22 h32 Z`} fill="#1A1A1A" />
        {#if onRamp}
          {@render ball({ x: 0, y: RAMP.start - (RAMP.start + RAMP.exit) * drop ** 2 })}
        {/if}
      </g>

      <!-- コートの玉。おわったら、ジャックにいちばん近い玉が光る -->
      {#each court.slice(1) as b, i}
        {#if b}
          {#if i === g.best}
            <circle cx={b.x} cy={b.y} r={BALL_R + 12} fill="#FFD400" stroke="#1A1A1A" stroke-width="4" />
          {/if}
          {@render ball(b)}
        {/if}
      {/each}
      {#if court[0]}
        <circle cx={court[0].x} cy={court[0].y} r={JACK_R - 2} fill="#FFFFFF" stroke="#1A1A1A" stroke-width="5" />
      {/if}
    </g>
  </svg>

  <!-- 残りの玉 -->
  <div class="left" role="img" aria-label={`のこり ${left}`}>
    {#each { length: g.total } as _, i}<i class:used={i >= left}></i>{/each}
  </div>

  {#if g.phase === "end"}
    <EndCard title={g.best < 0 ? "おわり！" : "いちばん ちかい！"} {onAgain} {onBack} />
  {/if}
</div>

<style>
  .boccia {
    position: relative;
    height: 100%;
    background: #9fb7c9;
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  .left {
    position: absolute;
    top: 10px;
    right: 10px;
    display: flex;
    gap: 6px;
    padding: 10px 14px;
    border-radius: 12px;
    background: var(--paper);
  }
  .left i {
    width: 22px;
    height: 22px;
    border-radius: 50%;
    border: 2px solid var(--line);
    background: #e0302d;
  }
  .left .used {
    background: none;
    opacity: 0.35;
  }
</style>
