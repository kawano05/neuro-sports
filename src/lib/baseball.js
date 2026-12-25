// =====================================================================
// baseball.js — 野球の決まり（画面に依存しない純粋関数。時刻はすべて performance.now() の ms）
//
// 回る円盤のふちにボールが乗っている。スイッチを押すとバットを振る。
// 振ったバットとボールが本当に重なった瞬間に、ボールが飛ぶ（contact）。重ならなければ空振りで、
// 円盤は回りつづける。「この時に押せば当たり」という枠は持たない。
//
// 飛ぶ向きと強さは、重なった時のバットの角度・速さと、バットのどこに当たったかで決まる。
//   早く振る → ボールがまだ前にあり、バットが回りきった所で当たる → 左へ
//   遅く振る → ボールが手前に来ていて、バットが出はじめで当たる → 右へ
//   先っぽに当たる → 弱い。線の外へ行けばファウル（打席に数えない）
//
// 仕組みは、本塁の回転台とスイッチで打つ野球盤（ユニバーサル野球）を参考にした。
// 名前・ロゴ・盤の絵や色・穴の並びは使っていない。
// =====================================================================

const RAD = Math.PI / 180;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

// --- 本塁まわり。座標はバットの軸が原点（x は右、y は手前が正） ------------------------

/** 本塁まわりの座標を盤に置く場所と縮尺。 */
export const BOX = { x: 476.25, y: 1000, s: 0.25 };
export const BALL = 24;
export const BAT = { r: 12, grip: 40, tip: 160 };
const GAP = BALL + BAT.r;
/** 円盤。左のふちを、ボールが上（投手側）から下（捕手側）へ通る。 */
export const DISC = { x: 265, y: -GAP - 8, r: 170 };

/** 円盤が1周する時間（ms）。支援者がスライダーで選ぶ。 */
export const SPIN_RANGE = { slow: 12000, fast: 3400 };

/** 構えの角度（0 が真横、90 が真下）と、構えから真横まで振る時間。 */
const REST = 125;
const FRONT_MS = 120;
const PEAK = (2 * REST) / FRONT_MS;
/** 真横を過ぎてから、体のまわりを回って構えに戻るまで。戻りのバットは、ボールの前を通らない。 */
const FOLLOW_MS = (2 * (360 - REST)) / PEAK;
export const SWING_MS = FRONT_MS + FOLLOW_MS;

/** 振りはじめて dt ms 後の、バットの角度（度）。真横まで速くなり、そのあと遅くなる。 */
export function batAngle(dt) {
  if (!(dt > 0) || dt >= SWING_MS) return REST;
  if (dt < FRONT_MS) return REST * (1 - (dt / FRONT_MS) ** 2);
  return -(360 - REST) * (1 - (1 - (dt - FRONT_MS) / FOLLOW_MS) ** 2);
}

/** バットの回る速さ（ラジアン/秒）。 */
const batSpeed = (dt) => RAD * 1000 * PEAK * (dt < FRONT_MS ? dt / FRONT_MS : 1 - (dt - FRONT_MS) / FOLLOW_MS);

/** 当たった瞬間に、バットとボールを少しだけ止める（重なった所と手ごたえが見えるように）。 */
export const STOP_MS = 60;

/** いまのバットの角度。 */
export function batNow(g, now) {
  const dt = now - g.swingAt;
  const at = g.hit ? g.hit.at - g.swingAt : Infinity;
  return batAngle(dt > at ? Math.max(at, dt - STOP_MS) : dt);
}

/** 円盤の角度（度）。0 は左のふち、正は通り過ぎたあと。frontAt は 0 を通る時刻。 */
export const discAngle = (g, t) => ((t - g.frontAt) / g.period) * 360;

/** 円盤の上のボールの位置。 */
export function ballAt(g, t) {
  const a = discAngle(g, t) * RAD;
  return { x: DISC.x - DISC.r * Math.cos(a), y: DISC.y + DISC.r * Math.sin(a) };
}

/** バット（軸 grip〜tip、太さ r）の、ボールにいちばん近い点と、すき間。負なら重なっている。 */
export function gapToBat(ball, angle) {
  const ax = Math.cos(angle * RAD);
  const ay = Math.sin(angle * RAD);
  const along = Math.max(BAT.grip, Math.min(BAT.tip, ball.x * ax + ball.y * ay));
  const dx = ball.x - along * ax;
  const dy = ball.y - along * ay;
  return { gap: Math.hypot(dx, dy) - GAP, along, dx, dy, ax, ay };
}

/** いちばん力の伝わる所（芯）と、芯から外れて力が抜ける広さ。 */
const SWEET = 98;
const SWEET_SPAN = 95;
/** 芯で当たったときの、ボールの速さ（本塁まわりの座標/秒）。これを力 1 とする。 */
const FULL_SPEED = 5000;

/**
 * 時刻 pressAt に振りはじめたとき、バットとボールが初めて重なる瞬間。重ならなければ null。
 * ボールは、当たった面と直角の向きへ、バットの速さではじかれる（円盤の動きも少し残る）。
 * @returns {{at:number, x:number, y:number, spray:number, power:number, sweet:number}|null}
 *   spray … 向き（度。センターが 0、左が負）、power … 強さ、sweet … 芯への近さ（0〜1）
 */
export function contact(g, pressAt) {
  for (let dt = 0; dt < SWING_MS; dt += 0.25) {
    const ball = ballAt(g, pressAt + dt);
    const c = gapToBat(ball, batAngle(dt));
    if (c.gap > 0) continue;
    const dist = Math.hypot(c.dx, c.dy);
    const n = { x: c.dx / dist, y: c.dy / dist };
    const bat = batSpeed(dt) * c.along;
    const a = discAngle(g, pressAt + dt) * RAD;
    const disc = (DISC.r * 2 * Math.PI * 1000) / g.period;
    const v0 = { x: disc * Math.sin(a), y: disc * Math.cos(a) };
    const push = (bat * c.ay - v0.x) * n.x + (-bat * c.ax - v0.y) * n.y;
    const sweet = clamp01(1 - ((c.along - SWEET) / SWEET_SPAN) ** 2);
    const v = { x: v0.x + 1.4 * sweet * push * n.x, y: v0.y + 1.4 * sweet * push * n.y };
    return {
      at: pressAt + dt,
      x: BOX.x + ball.x * BOX.s,
      y: BOX.y + ball.y * BOX.s,
      spray: Math.atan2(v.x, -v.y) / RAD,
      power: Math.hypot(v.x, v.y) / FULL_SPEED,
      sweet,
    };
  }
  return null;
}

// --- 盤（本塁が 500,1000、上が外野。フェンスはセンターが遠く、線ぞいが近い） ---------------

export const HOME = { x: 500, y: 1000 };
export const FENCE_R = 600;
export const LINE_R = 470;
/** 内野の土の広さ。ここより内で止まったらアウト、外で止まったらヒット。 */
export const INFIELD_R = 255;

/** 結果。1〜4 は何塁打か。 */
export const OUT = 0;
export const FOUL = -1;

/** 本塁から見た角度 spray での、フェンスまでの距離。 */
export function fenceR(spray) {
  return LINE_R + (FENCE_R - LINE_R) * Math.cos(Math.min(45, Math.abs(spray)) * 2 * RAD);
}

/** フェンスの区画。真ん中ほど長打で、ヒットの区画のあいだにアウトの区画がある。 */
export const WALL = [
  { from: -45, to: -33, n: 1 },
  { from: -33, to: -26, n: OUT },
  { from: -26, to: -18, n: 2 },
  { from: -18, to: -12, n: OUT },
  { from: -12, to: -5, n: 3 },
  { from: -5, to: 5, n: 4 },
  { from: 5, to: 12, n: 3 },
  { from: 12, to: 18, n: OUT },
  { from: 18, to: 26, n: 2 },
  { from: 26, to: 33, n: OUT },
  { from: 33, to: 45, n: 1 },
];

/** 本塁から r、向き spray の点。 */
export const fieldPoint = (r, spray) => ({ x: HOME.x + r * Math.sin(spray * RAD), y: HOME.y - r * Math.cos(spray * RAD) });

/** 野手のいる位置の穴。ゆっくり転がってきたボールは落ちて、アウト。 */
export const POCKET_R = 26;
export const POCKETS = [
  [175, -38],
  [235, -15],
  [235, 15],
  [175, 38],
  [430, -28],
  [470, 0],
  [430, 28],
].map(([r, spray]) => fieldPoint(r, spray));

const FLY_R = 8;
/** 力 1 で、止まるまでに進む道のり。道のりは速さの2乗に比例する。 */
const REACH = 760;
/** 転がりのブレーキ（単位/秒²）。 */
const DECEL = 260;
/** これより遅ければ穴に落ちる（速いボールは飛びこえる）。 */
const CAPTURE_SPEED = 330;
const FPS = 60;

const gauss = (rng) => Math.sqrt(-2 * Math.log(Math.max(1e-9, rng()))) * Math.cos(2 * Math.PI * rng());

/**
 * 打ったボールが止まるまで。芯に近いほど高く遠くへ飛び、落ちて2回はねて、転がる。
 * 飛んでいる間は穴に落ちない。落ちる前にホームランの区画をこえたらスタンドに入る。
 * @returns {{frames: Array<[number,number,number]>, durationMs: number, landMs: number|null, n: number, pocket: boolean}}
 *   frames は 1/60 秒ごとの [x, y, 高さ]
 */
export function flight({ x, y, spray, power, sweet }, rng = Math.random) {
  // 同じ振り方でも、少しだけばらつく。
  const a = (spray + gauss(rng) * 3) * RAD;
  const reach = Math.max(40, REACH * power ** 2 * (1 + gauss(rng) * 0.06));
  const carry = reach * (0.3 + 0.55 * sweet);
  const loft = carry * (0.12 + 0.22 * sweet);
  const arcs = [
    [0, carry, loft],
    [carry, carry * 1.12, loft * 0.18],
    [carry * 1.12, carry * 1.17, loft * 0.05],
  ];
  const height = (d) => {
    const arc = arcs.find(([from, to]) => d > from && d < to);
    if (!arc) return 0;
    const k = (d - arc[0]) / (arc[1] - arc[0]);
    return 4 * arc[2] * k * (1 - k);
  };

  const frames = [[x, y, 0]];
  const STEPS = 4;
  const dt = 1 / (FPS * STEPS);
  let v = Math.sqrt(2 * DECEL * reach);
  let d = 0;
  let z = 0;
  let n = null;
  let over = false;
  let pocket = false;
  let landMs = null;
  for (let step = 1; n === null || over; step += 1) {
    v = Math.max(0, v - DECEL * dt);
    d += v * dt;
    x += Math.sin(a) * v * dt;
    y -= Math.cos(a) * v * dt;
    z = height(d);
    const r = Math.hypot(x - HOME.x, y - HOME.y);
    const at = Math.atan2(x - HOME.x, HOME.y - y) / RAD;
    const fair = Math.abs(at) <= 45;
    const fence = fenceR(at) - FLY_R;
    if (over) {
      if (d >= carry || r >= fence + 150) {
        z = 0;
        over = false;
      }
    } else {
      if (landMs === null && d >= carry) landMs = (step * 1000) / (FPS * STEPS);
      if (r >= fence) {
        n = fair ? WALL.find((w) => at <= w.to).n : FOUL;
        over = n === 4 && d < carry && z > 4;
      } else if (fair && z === 0 && v < CAPTURE_SPEED) {
        const p = POCKETS.find((q) => Math.hypot(x - q.x, y - q.y) < POCKET_R);
        if (p) {
          ({ x, y } = p);
          n = OUT;
          pocket = true;
        }
      }
      if (n === null && v === 0) n = !fair ? FOUL : r < INFIELD_R ? OUT : 1;
    }
    if (step % STEPS === 0 || (n !== null && !over)) frames.push([x, y, z]);
  }
  // 空中でフェンスに当たったら、その場で下に落ちる。
  for (let i = 1, top = z; top > 0 && i <= 12; i += 1) frames.push([x, y, top * (1 - (i / 12) ** 2)]);
  return { frames, durationMs: ((frames.length - 1) / FPS) * 1000, landMs, n, pocket };
}

/** 飛んでいるボールの、いまの [x, y, 高さ] と、コマの番号。 */
export function flightNow(g, now) {
  const { frames } = g.roll;
  const f = Math.min(frames.length - 1, Math.max(0, ((now - g.hit.at - STOP_MS) / 1000) * FPS));
  const i = Math.floor(f);
  const a = frames[i];
  const b = frames[Math.min(frames.length - 1, i + 1)];
  const [x, y, z] = a.map((v, k) => v + (b[k] - v) * (f - i));
  return { x, y, z, i };
}

// --- 試合（ひとりで、決めた数だけ打つ。点は何塁打か。ファウルと空振りは数えない） ----------

/** 止まってから、結果を見せておく時間。 */
export const RESULT_MS = 1900;

/** 次のボール。円盤の向こう側から来る。 */
function newBall(g, now) {
  const lead = Math.max(2600, Math.min(g.period * 0.75, 4500));
  return { ...g, phase: "spin", ballFrom: now, frontAt: now + lead, swingAt: -Infinity, hit: null, roll: null, n: null, resultAt: null };
}

/** @param {{spinMs:number, atBats:number}} set atBats は打つ数（0 は ずっと） */
export function newGame(now, { spinMs, atBats }) {
  return newBall({ period: spinMs, atBats, log: [], score: 0 }, now);
}

/** スイッチを押した: 振る。重なるなら、当たる瞬間と飛び方もここで決まる。 */
export function press(g, t, rng) {
  if (g.phase !== "spin" || t < g.swingAt + SWING_MS) return g;
  const hit = contact(g, t);
  return { ...g, swingAt: t, hit, roll: hit && flight(hit, rng) };
}

/** 時間を進める。変わらなければ同じ g を返す。 */
export function tick(g, now) {
  if (g.phase === "spin" && g.hit && now >= g.hit.at) return { ...g, phase: "flight" };
  if (g.phase === "flight" && now >= g.hit.at + STOP_MS + g.roll.durationMs) {
    const { n } = g.roll;
    const counted = n === FOUL ? g : { ...g, log: [...g.log, n], score: g.score + n };
    return { ...counted, phase: "result", n, resultAt: now };
  }
  if (g.phase === "result" && now >= g.resultAt + RESULT_MS) {
    return g.atBats && g.log.length >= g.atBats ? { ...g, phase: "done" } : newBall(g, now);
  }
  return g;
}

/** 設定を反映する。円盤の今の角度は変えない。打っている途中なら、次のボールから。 */
export function configure(g, now, { spinMs, atBats }) {
  if (g.phase !== "spin" || g.hit || (g.period === spinMs && g.atBats === atBats)) return g;
  return { ...g, atBats, period: spinMs, frontAt: now + ((g.frontAt - now) / g.period) * spinMs };
}

/** まっすぐ打てる押しどきが、左のふちを通る時刻から何 ms 後か。 */
const straightAfter = (period) => (Math.asin((-GAP - DISC.y) / DISC.r) / (2 * Math.PI)) * period - FRONT_MS;

/** (from, to] に鳴らす合図。押しどきに「ポーン」、その前に「ピッ」を2つ。 */
export function cuesBetween(g, from, to) {
  if (g.phase !== "spin" || g.hit) return [];
  const beat = Math.min(g.period / 4, 650);
  const cues = [];
  for (const [kind, lead] of [["tick", 2 * beat], ["tick", beat], ["now", 0]]) {
    const base = g.frontAt + straightAfter(g.period) - lead;
    const at = base + (Math.floor((from - base) / g.period) + 1) * g.period;
    if (at <= to && at > g.ballFrom) cues.push({ kind, at });
  }
  return cues;
}
