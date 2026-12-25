// =====================================================================
// boccia.js — ボッチャの決まり（画面に依存しない純粋関数。時刻はすべて performance.now() の ms）
//
// 回転台に乗ったランプ（すべり台）が左右に首を振る。スイッチを押すと止まり、玉がランプを下りて転がる
// （ケアの方舟の「プロトタイプ３版」を画面に移したもの）。転がる距離はいつも同じで、向きだけをねらう。
// 決めた数だけ投げたら、ジャック（白い的の玉）にいちばん近い玉が光る。
// =====================================================================

const RAD = Math.PI / 180;

/** コート（画面の単位）。y が小さいほど奥。玉は見やすいよう、本物より大きい。 */
export const COURT = { w: 600, h: 900 };
export const BALL_R = 28;
export const JACK_R = 21;
/** 回転台の中心と、そこからランプの出口まで・玉を置く所（出口と反対側）までの長さ。 */
export const TURNTABLE = { x: 300, y: 1035 };
export const RAMP = { exit: 150, start: 85 };
/** 首振りの片側の角度（度）。 */
export const AIM_MAX = 20;
/** 首振り1往復の時間（ms）。支援者がスライダーで選ぶ。 */
export const SWEEP_RANGE = { slow: 6400, fast: 3300 };
/** 出口から止まるまでに転がる距離と、転がりのブレーキ（単位/秒²）。 */
export const ROLL = 600;
const DECEL = 320;
const EXIT_SPEED = Math.sqrt(2 * DECEL * ROLL);
/** ランプを下りる時間。止まった所から一定に速くなり、出口での速さが転がりはじめにつながる。 */
export const DROP_MS = ((2 * (RAMP.exit + RAMP.start)) / EXIT_SPEED) * 1000;
/** 止まってから、次の玉へ移るまで。 */
const SETTLE_MS = 1000;
export const FPS = 60;

/** 時刻 t のランプの向き（度。右が正）。t0 に真ん中から右へ振りはじめる。端でも速さは変わらない。 */
export function aimAt(t, t0, period) {
  const k = ((((t - t0) / period + 0.25) % 1) + 1) % 1;
  return (k < 0.5 ? 4 * k - 1 : 3 - 4 * k) * AIM_MAX;
}

/** 回転台の中心から距離 r、向き angle の点。 */
export const fromTable = (r, angle) => ({ x: TURNTABLE.x + r * Math.sin(angle * RAD), y: TURNTABLE.y - r * Math.cos(angle * RAD) });

const inCourt = ({ x, y }) => x >= 0 && x <= COURT.w && y >= 0 && y <= COURT.h + BALL_R;

/**
 * 玉を転がす。玉どうしは、ぶつかるとはじかれる（同じ重さ、はね返り 0.86）。
 * コートの外へ出た玉は無くなり、ジャックが出たら、まんなかの × に戻す。
 * @returns {{frames: Array<Array<[number,number]|null>>, durationMs: number, hits: number[], jack: {x,y}, balls: Array<{x,y}|null>}}
 *   frames は 1/60 秒ごとの [ジャック, 玉…, 投げた玉] の位置。hits はぶつかった時刻（秒）
 */
export function roll(jack, balls, angle) {
  const still = (p, r) => ({ x: p.x, y: p.y, r, vx: 0, vy: 0 });
  const thrown = still(fromTable(RAMP.exit, angle), BALL_R);
  thrown.vx = EXIT_SPEED * Math.sin(angle * RAD);
  thrown.vy = -EXIT_SPEED * Math.cos(angle * RAD);
  const all = [still(jack, JACK_R), ...balls.map((b) => b && still(b, BALL_R)), thrown];
  const snapshot = () => all.map((b) => b && [b.x, b.y]);

  const frames = [snapshot()];
  const hits = [];
  const STEPS = 4;
  const dt = 1 / (FPS * STEPS);
  for (let step = 1; all.some((b) => b && (b.vx || b.vy)); step += 1) {
    for (const b of all) {
      const v = b && Math.hypot(b.vx, b.vy);
      if (!v) continue;
      const k = Math.max(0, v - DECEL * dt) / v;
      b.vx *= k;
      b.vy *= k;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
    }
    all.forEach((a, i) => {
      for (const b of a ? all.slice(i + 1) : []) {
        if (!b) continue;
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        const overlap = a.r + b.r - dist;
        if (overlap <= 0 || !dist) continue;
        const nx = (b.x - a.x) / dist;
        const ny = (b.y - a.y) / dist;
        a.x -= (nx * overlap) / 2;
        a.y -= (ny * overlap) / 2;
        b.x += (nx * overlap) / 2;
        b.y += (ny * overlap) / 2;
        const push = 0.93 * ((a.vx - b.vx) * nx + (a.vy - b.vy) * ny);
        if (push <= 0) continue;
        a.vx -= push * nx;
        a.vy -= push * ny;
        b.vx += push * nx;
        b.vy += push * ny;
        hits.push(step * dt);
      }
    });
    all.forEach((b, i) => {
      if (b && !inCourt(b)) all[i] = null;
    });
    if (step % STEPS === 0) frames.push(snapshot());
  }
  frames.push(snapshot());
  const [j, ...rest] = all.map((b) => b && { x: b.x, y: b.y });
  return { frames, durationMs: ((frames.length - 1) / FPS) * 1000, hits, jack: j || { x: COURT.w / 2, y: COURT.h / 2 }, balls: rest };
}

/** コマ f（小数）の位置。前後のコマをつなぐ。 */
export function frameAt(frames, f) {
  const i = Math.max(0, Math.min(frames.length - 1, Math.floor(f)));
  const next = frames[Math.min(frames.length - 1, i + 1)];
  const k = Math.min(1, Math.max(0, f - i));
  return frames[i].map((p, id) => p && next[id] && { x: p[0] + (next[id][0] - p[0]) * k, y: p[1] + (next[id][1] - p[1]) * k });
}

/** ジャックの置き場所。首振りでねらえて、玉がちょうど届くあたり（近すぎると、よくねらうほど遠くへはじいてしまう）。 */
export const placeJack = (rng = Math.random) => fromTable(RAMP.exit + ROLL + 10 + rng() * 45, (rng() * 2 - 1) * 14);

/** ジャックにいちばん近い玉の番号（コートに1つも無ければ -1）。 */
export function closest(jack, balls) {
  const d = balls.map((b) => (b ? Math.hypot(b.x - jack.x, b.y - jack.y) : Infinity));
  const best = Math.min(...d);
  return best === Infinity ? -1 : d.indexOf(best);
}

/** @param {{sweepMs:number, balls:number}} set */
export function newGame(now, set, rng) {
  return { phase: "aim", period: set.sweepMs, total: set.balls, startedAt: now, aimT0: now, jack: placeJack(rng), balls: [], angle: 0, releasedAt: null, roll: null, best: -1 };
}

/** スイッチを押した: ランプを止めて、玉を放す。 */
export function press(g, t) {
  if (g.phase !== "aim") return g;
  const angle = aimAt(t, g.aimT0, g.period);
  return { ...g, phase: "roll", angle, releasedAt: t, roll: roll(g.jack, g.balls, angle) };
}

/** 時間を進める。変わらなければ同じ g を返す。 */
export function tick(g, now) {
  if (g.phase !== "roll" || now < g.releasedAt + DROP_MS + g.roll.durationMs + SETTLE_MS) return g;
  const { jack, balls } = g.roll;
  if (balls.length >= g.total) return { ...g, phase: "end", jack, balls, best: closest(jack, balls) };
  // ランプは、止まった向きから続けて動く。
  return { ...g, phase: "aim", jack, balls, startedAt: now, aimT0: g.aimT0 + now - g.releasedAt, roll: null };
}

/** 設定を反映する。首振りの今の向きは変えない。 */
export function configure(g, now, set) {
  if (g.phase !== "aim" || (g.period === set.sweepMs && g.total === set.balls)) return g;
  // もう投げた数より少なくしたときは、次の1球で終わる。
  return { ...g, total: set.balls, period: set.sweepMs, aimT0: now - ((now - g.aimT0) / g.period) * set.sweepMs };
}

/** (from, to] に鳴らす合図。ランプがジャックのほうを向いた瞬間に「ポーン」。 */
export function cuesBetween(g, from, to) {
  if (g.phase !== "aim") return [];
  const quarter = Math.atan2(g.jack.x - TURNTABLE.x, TURNTABLE.y - g.jack.y) / RAD / AIM_MAX / 4;
  if (Math.abs(quarter) > 0.25) return []; // はじかれて、首振りの外へ出た
  return [quarter, 0.5 - quarter]
    .map((phase) => g.aimT0 + phase * g.period)
    .map((base) => base + (Math.floor((from - base) / g.period) + 1) * g.period)
    .filter((at) => at <= to && at > g.startedAt)
    .map((at) => ({ kind: "now", at }));
}
