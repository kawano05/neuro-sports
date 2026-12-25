<script>
  // =====================================================================
  // 野球の画面。決まりは lib/baseball.js。
  // バットとボールは、当たりの計算に使う形（BAT・BALL）に合わせて描く。重なって見えた時が、当たった時。
  // 打つ前は本塁へ寄り、打つとカメラが盤全体へ引く。止まったら結果を見せて、次のボールへ寄り直す。
  // =====================================================================
  import { get } from "svelte/store";
  import { prefs } from "../lib/prefs.js";
  import * as audio from "../lib/audio.js";
  import { gameLoop } from "../lib/loop.js";
  import { rb, HIT_LABELS } from "../lib/text.js";
  import {
    BALL, BAT, BOX, DISC, FENCE_R, FOUL, HOME, INFIELD_R, LINE_R, OUT, POCKETS, POCKET_R, RESULT_MS, STOP_MS, WALL,
    ballAt, batNow, configure, cuesBetween, discAngle, fenceR, fieldPoint, flightNow, newGame, press as swing, tick,
  } from "../lib/baseball.js";
  import EndCard from "./EndCard.svelte";

  let { onAgain, onBack } = $props();

  let now = $state(performance.now());
  let g = $state.raw(newGame(performance.now(), get(prefs)));

  gameLoop(
    (t) => {
      now = t;
      const next = tick(configure(g, t, $prefs), t);
      if (next.phase !== g.phase) onPhase(next);
      g = next;
    },
    (from, to) => cuesBetween(g, from, to)
  );

  function onPhase({ phase, n, score }) {
    if (phase === "result") {
      if (n === 4) audio.cheer(1.6);
      else audio.chime(n > 0 ? 523.25 + n * 110 : 330);
      audio.say(HIT_LABELS[n]);
    } else if (phase === "done") {
      audio.fanfare();
      audio.say(`おわり。${score}てん`);
    }
  }

  export function press(t) {
    const next = swing(g, t);
    if (next === g) return;
    g = next;
    audio.swing();
    if (!g.hit) return;
    const delay = (g.hit.at - performance.now()) / 1000;
    audio.batHit(g.hit.sweet, delay);
    if (g.roll.landMs) audio.land(delay + (STOP_MS + g.roll.landMs) / 1000);
  }

  // --- 絵の部品 ------------------------------------------------------------
  const RESULT_COLOR = { "-1": "#8A8F99", 0: "#8A8F99", 1: "#FFFFFF", 2: "#A5D86E", 3: "#C3A6F0", 4: "#FF9F1C" };
  const at = ({ x, y }) => `${x.toFixed(1)} ${y.toFixed(1)}`;
  /** フェンスにそった線。d だけ外（負なら内）へずらす。 */
  const fence = (from, to, d) => {
    const steps = Math.ceil((to - from) / 1.5);
    return Array.from({ length: steps + 1 }, (_, i) => from + ((to - from) * i) / steps).map((s) => at(fieldPoint(fenceR(s) + d, s))).join(" L ");
  };
  const fan = (d) => `M ${at(HOME)} L ${fence(-45, 45, d)} Z`;
  const INFIELD = `M ${at(HOME)} L ${at(fieldPoint(INFIELD_R, -45))} A ${INFIELD_R} ${INFIELD_R} 0 0 1 ${at(fieldPoint(INFIELD_R, 45))} Z`;
  const BASES = [fieldPoint(160, 45), fieldPoint(160 * Math.SQRT2, 0), fieldPoint(160, -45)];
  const SEATS = Array.from({ length: 5 }, (_, row) =>
    Array.from({ length: 26 + row * 2 }, (_, i) => {
      const s = -43 + (86 * i) / (25 + row * 2);
      return { ...fieldPoint(fenceR(s) + 40 + row * 30, s), s };
    })
  ).flat();
  const FIREWORKS = [
    { ...fieldPoint(FENCE_R + 100, -14), color: "#FFD400", from: 0 },
    { ...fieldPoint(FENCE_R + 80, 14), color: "#FF5C8A", from: 0.15 },
    { ...fieldPoint(FENCE_R + 150, 0), color: "#5BC8FF", from: 0.3 },
  ];

  // --- 動き ----------------------------------------------------------------
  const clamp01 = (k) => Math.max(0, Math.min(1, k));
  const ease = (k) => (k < 0.5 ? 2 * k * k : 1 - (2 - 2 * k) ** 2 / 2);
  const mix = (a, b, k) => a + (b - a) * k;

  const flying = $derived(g.phase === "flight" || g.phase === "result");
  const ball = $derived(flying ? flightNow(g, now) : null);
  const onDisc = $derived(g.phase === "spin" ? ballAt(g, now) : null);
  const sinceHit = $derived(flying ? now - g.hit.at : -1);
  const sinceResult = $derived(g.phase === "result" ? now - g.resultAt : -1);

  let w = $state(1);
  let h = $state(1);
  const NEAR = { x: 423, y: 931, w: 180, h: 118 };
  const FAR = { x: 20, y: 170, w: 960, h: 880 };
  const view = $derived.by(() => {
    const k = ease(clamp01((sinceHit - STOP_MS) / 620)) * (1 - ease(clamp01((sinceResult - RESULT_MS + 700) / 700)));
    return { x: mix(NEAR.x, FAR.x, k), y: mix(NEAR.y, FAR.y, k), w: mix(NEAR.w, FAR.w, k), h: mix(NEAR.h, FAR.h, k) };
  });
  /** 画面の 1px が、盤でいくつか（引いたときも、ボールと線が見える太さにする）。 */
  const px = $derived(Math.max(view.w / w, view.h / h));
  const ballR = $derived(Math.max(BALL * BOX.s, 14 * px));
  const trail = $derived(ball ? [...g.roll.frames.slice(0, ball.i + 1), [ball.x, ball.y, ball.z]].map(([x, y, z]) => at({ x, y: y - z })).join(" L ") : "");
</script>

{#snippet baseball(r)}
  <g transform={`scale(${r / BALL})`}>
    <circle r={BALL - 1} fill="#FFFFFF" stroke="#1A1A1A" stroke-width="4" />
    <path d="M-10 -16 Q 1 0 -10 16 M10 -16 Q -1 0 10 16" fill="none" stroke="#E0302D" stroke-width="3.4" />
  </g>
{/snippet}

<div class="baseball" bind:clientWidth={w} bind:clientHeight={h}>
  <svg viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} aria-hidden="true">
    <defs>
      <pattern id="mow" width="48" height="48" patternUnits="userSpaceOnUse">
        <rect width="48" height="48" fill="#5DBB63" />
        <rect width="24" height="48" fill="#54B05A" />
      </pattern>
    </defs>

    <!-- 盤 -->
    <rect x="-600" y="-400" width="2200" height="2000" fill="#4FA656" />
    <path d={fan(180)} fill="#8E9AAF" />
    {#each SEATS as { x, y, s }}
      <rect x={x - 9} y={y - 5} width="18" height="10" rx="3" fill="#B9C3D4" transform={`rotate(${s} ${x} ${y})`} />
    {/each}
    <path d={fan(0)} fill="url(#mow)" stroke="#1A1A1A" stroke-width="4" />
    <path d={INFIELD} fill="#E2B57E" />
    <path d={`M ${at(HOME)} L ${BASES.map(at).join(" L ")} Z`} fill="url(#mow)" />
    <path d={`M ${at(fieldPoint(LINE_R, -45))} L ${at(HOME)} L ${at(fieldPoint(LINE_R, 45))}`} fill="none" stroke="#FFFFFF" stroke-width="4" />
    {#each BASES as b}
      <rect x={b.x - 11} y={b.y - 11} width="22" height="22" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="3" transform={`rotate(45 ${at(b)})`} />
    {/each}
    {#each WALL as { from, to, n }}
      {@const s = (from + to) / 2}
      {@const p = fieldPoint(fenceR(s) + 16, s)}
      <path d={`M ${fence(from, to, -14)}`} fill="none" stroke={RESULT_COLOR[n]} stroke-width="26" />
      <path d={`M ${fence(to - 0.4, to + 0.4, -14)}`} fill="none" stroke="#1A1A1A" stroke-width="28" />
      <text x={p.x} y={p.y} writing-mode="tb" text-anchor="end" transform={`rotate(${s} ${at(p)})`}>{HIT_LABELS[n]}</text>
    {/each}
    {#each POCKETS as p}
      <circle cx={p.x} cy={p.y} r={POCKET_R + 7} fill={RESULT_COLOR[OUT]} stroke="#1A1A1A" stroke-width="3" />
      <circle cx={p.x} cy={p.y} r={POCKET_R - 2} fill="#2B2B2B" />
      <text class="hole" x={p.x} y={p.y + POCKET_R + 30} text-anchor="middle">{HIT_LABELS[OUT]}</text>
    {/each}

    <!-- 本塁まわり（座標はバットの軸が原点） -->
    <g transform={`translate(${BOX.x} ${BOX.y}) scale(${BOX.s})`}>
      <ellipse cx="150" cy="-20" rx="340" ry="240" fill="#E2B57E" stroke="#C9965C" stroke-width="6" />
      <rect x="-80" y="-150" width="130" height="290" rx="6" fill="none" stroke="#FFFFFF" stroke-width="6" opacity="0.9" />
      <g transform={`translate(${DISC.x} ${DISC.y})`}>
        <path d="M-212 -118 L212 -118 L212 78 L0 214 L-212 78 Z" fill="#FFFFFF" stroke="#1A1A1A" stroke-width="6" stroke-linejoin="round" />
        <circle r={DISC.r + 32} fill="#FFF3D6" stroke="#1A1A1A" stroke-width="7" />
        <g transform={`rotate(${-discAngle(g, now)})`} stroke="#D9C49A" stroke-linecap="round">
          {#each [0, 30, 60, 90, 120, 150] as a}
            <path d={`M${-DISC.r - 18} 0 H${DISC.r + 18}`} stroke-width="5" transform={`rotate(${a})`} />
          {/each}
          <circle r={DISC.r} fill="none" stroke-width="3" />
          <circle r="34" fill="#1A1A1A" stroke="none" />
        </g>
      </g>

      {#if onDisc}
        <g transform={`translate(${at(onDisc)})`}>{@render baseball(BALL)}</g>
      {/if}

      {#if sinceHit >= 0 && sinceHit < 320}
        {@const k = sinceHit / 320}
        <g transform={`translate(${(g.hit.x - BOX.x) / BOX.s} ${(g.hit.y - BOX.y) / BOX.s}) scale(${0.6 + k * 1.2})`} opacity={1 - k}>
          <path d="M0 -70 L16 -18 L68 -22 L26 10 L44 62 L0 30 L-44 62 L-26 10 L-68 -22 L-16 -18 Z" fill="#FFF27A" stroke="#1A1A1A" stroke-width="4" />
        </g>
      {/if}

      <!-- バッター（上から見た形）。肩・腕・バットがいっしょに回る -->
      <g transform={`rotate(${batNow(g, now)})`} stroke="#1A1A1A" stroke-width="5" stroke-linejoin="round">
        <ellipse rx="19" ry="40" fill="#E0302D" />
        <path d={`M4 -30 Q30 -26 ${BAT.grip + 12} -4 M4 30 Q30 26 ${BAT.grip + 12} 4`} fill="none" stroke-width="17" stroke-linecap="round" />
        <path d={`M4 -30 Q30 -26 ${BAT.grip + 12} -4 M4 30 Q30 26 ${BAT.grip + 12} 4`} fill="none" stroke="#F5C9A5" stroke-width="9" stroke-linecap="round" />
        <path d={`M${BAT.grip} -5 L78 -11 L${BAT.tip} -11 A11 11 0 0 1 ${BAT.tip} 11 L78 11 L${BAT.grip} 5 Z`} fill="#C8873F" stroke-width="4" />
      </g>
      <circle r="25" fill="#E0302D" stroke="#1A1A1A" stroke-width="5" />
    </g>

    <!-- 飛ぶボール。影は地面に残り、ボールは高いほど上に、大きく見える -->
    {#if ball}
      <path d={`M ${trail}`} fill="none" stroke="#FFFFFF" stroke-width={4 * px} stroke-linejoin="round" opacity="0.85" />
      <ellipse cx={ball.x} cy={ball.y} rx={ballR * 1.1} ry={ballR * 0.6} fill="#1A1A1A" opacity="0.35" />
      <g transform={`translate(${ball.x} ${ball.y - ball.z})`}>{@render baseball(ballR * (sinceResult >= 0 && g.roll.pocket ? 0.75 : 1 + ball.z / 220))}</g>
    {/if}
    {#if g.n === 4}
      {#each FIREWORKS as { x, y, color, from }}
        {@const k = clamp01((sinceResult / 1300 - from) / 0.6)}
        {#if k > 0 && k < 1}
          {#each { length: 10 } as _, i}
            <circle cx={x + (14 + k * 70) * Math.cos(i * 0.628)} cy={y + (14 + k * 70) * Math.sin(i * 0.628)} r={12 - 9 * k} fill={color} stroke="#1A1A1A" stroke-width="2" />
          {/each}
        {/if}
      {/each}
    {/if}
  </svg>

  {#if g.phase === "result"}
    <div class="word" class:hr={g.n === 4} class:out={g.n === OUT || g.n === FOUL}>{HIT_LABELS[g.n]}！</div>
  {/if}

  <!-- 点と、打席ごとの結果（残りは空の丸） -->
  <div class="score">
    {@html rb("得点[とくてん]")} <b>{g.score}</b>
    <span class="bats">
      {#each { length: g.atBats } as _, i}<i style:background={RESULT_COLOR[g.log[i]]}></i>{/each}
    </span>
  </div>

  {#if g.phase === "done"}
    <EndCard title={`${g.score}てん！`} {onAgain} {onBack}>
      <ul class="hits">
        {#each g.log as n}<li style:background={RESULT_COLOR[n]}>{HIT_LABELS[n]}</li>{/each}
      </ul>
    </EndCard>
  {/if}
</div>

<style>
  .baseball {
    position: relative;
    height: 100%;
    background: #4fa656;
  }
  svg {
    display: block;
    width: 100%;
    height: 100%;
  }
  text {
    font-size: 22px;
    font-weight: 900;
    fill: #fff;
    stroke: #1a1a1a;
    stroke-width: 6;
    paint-order: stroke;
  }
  .hole {
    fill: #1a1a1a;
    stroke: #fff;
  }
  .word {
    position: absolute;
    top: 6%;
    left: 50%;
    transform: translateX(-50%);
    font-size: clamp(2.2rem, 7vmin, 4.4rem);
    font-weight: 900;
    color: #fff;
    -webkit-text-stroke: 3px #1a1a1a;
    paint-order: stroke fill;
    text-shadow: 0 5px 0 #1a1a1a;
    white-space: nowrap;
    animation: pop 0.35s ease-out;
    pointer-events: none;
  }
  .word.hr {
    color: var(--homerun);
  }
  .word.out {
    color: #c9ccd2;
  }
  @keyframes pop {
    0% {
      transform: translateX(-50%) scale(0.4);
    }
    70% {
      transform: translateX(-50%) scale(1.12);
    }
  }
  .score {
    position: absolute;
    top: 10px;
    right: 10px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 4px 16px;
    border-radius: 12px;
    background: #1a1a1a;
    color: #fff;
    font-weight: 800;
  }
  .score b {
    font-size: clamp(1.8rem, 5.5vmin, 3rem);
    line-height: 1.2;
    font-variant-numeric: tabular-nums;
  }
  .bats {
    display: flex;
    gap: 6px;
  }
  .bats i {
    width: 18px;
    height: 18px;
    border-radius: 50%;
    border: 2px solid #8a8f99;
  }
  .hits {
    flex-basis: 100%;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 6px;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .hits li {
    padding: 2px 12px;
    border: 2px solid var(--ink);
    border-radius: 8px;
    font-weight: 800;
  }
</style>
