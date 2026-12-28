// 決まり（純粋関数）のテスト。`npm test` で走る。
import test from "node:test";
import assert from "node:assert/strict";

const saved = new Map();
globalThis.localStorage = { getItem: (k) => saved.get(k) ?? null, setItem: (k, v) => saved.set(k, v) };

const B = await import("../src/lib/baseball.js");
const C = await import("../src/lib/boccia.js");
const { positionOf, periodAt } = await import("../src/lib/speed.js");
const { DEFAULTS, loadPrefs, updatePrefs } = await import("../src/lib/prefs.js");
const { rb } = await import("../src/lib/text.js");
const { SOUNDS } = await import("../src/lib/sounds.js");

const near = (a, b, within, message) => assert.ok(Math.abs(a - b) <= within, `${message ?? ""} ${a} ≠ ${b} (±${within})`);
/** 決まった並びの乱数（テストが毎回同じになるように）。 */
const seeded = (seed) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
/** ばらつきを 0 にする乱数（cos(π/2) = 0）。 */
const steady = () => 0.25;

const SET = { spinMs: 6000, atBats: 2 };
const GAME = B.newGame(0, SET);
/** 時刻 t のあとの、まっすぐ打てる押しどき。ボールが左のふちへ来る少し前後だけを探す。 */
function straightFrom(g, t) {
  const front = g.frontAt + Math.ceil((t + 250 - g.frontAt) / g.period) * g.period;
  const off = (at) => Math.abs(B.contact(g, at)?.spray ?? Infinity);
  return Array.from({ length: 100 }, (_, i) => front - 250 + i * 4).reduce((a, b) => (off(b) < off(a) ? b : a));
}
const STRAIGHT = straightFrom(GAME, 0);

// --- 野球: バットとボール -------------------------------------------------

test("当たるのは、バットとボールが重なった瞬間。その直前までは離れている", () => {
  for (const period of [3400, 6000, 12000]) {
    const g = B.newGame(0, { ...SET, spinMs: period });
    let hits = 0;
    for (let t = 0; t < period; t += 50) {
      const c = B.contact(g, t);
      if (!c) continue;
      hits += 1;
      const gapAt = (at) => B.gapToBat(B.ballAt(g, at), B.batAngle(at - t)).gap;
      assert.ok(gapAt(c.at) <= 0 && gapAt(c.at) > -8, `重なっている ${gapAt(c.at)}`);
      for (let at = t; at < c.at; at += 1) assert.ok(gapAt(at) > 0, "その前は離れている");
    }
    assert.ok(hits > 0);
  }
});

test("空振りのときは、振り終わるまで一度も重ならない", () => {
  let misses = 0;
  for (let t = 0; t < 6000; t += 50) {
    if (B.contact(GAME, t)) continue;
    misses += 1;
    for (let dt = 0; dt <= B.SWING_MS; dt += 1) assert.ok(B.gapToBat(B.ballAt(GAME, t + dt), B.batAngle(dt)).gap > 0);
  }
  assert.ok(misses > 20);
});

test("構えているバットに、回っているボールは触れない", () => {
  for (let t = 0; t < 6000; t += 10) assert.ok(B.gapToBat(B.ballAt(GAME, t), B.batAngle(0)).gap > 20);
});

test("バットはなめらかに1周して、構えに戻る", () => {
  assert.equal(B.batAngle(0), B.batAngle(B.SWING_MS));
  let prev = B.batAngle(0);
  for (let dt = 1; dt < B.SWING_MS; dt += 1) {
    const a = B.batAngle(dt);
    assert.ok(a < prev && prev - a < 2.2);
    prev = a;
  }
  near(prev, B.batAngle(0) - 360, 1);
});

test("早く振ると左、ちょうどよいとまっすぐ、遅く振ると右へ飛ぶ", () => {
  near(B.contact(GAME, STRAIGHT).spray, 0, 1.5);
  const sprays = [-300, -200, -100, 0, 100, 200, 300].map((d) => B.contact(GAME, STRAIGHT + d).spray);
  sprays.reduce((a, b) => (assert.ok(b > a), b));
  assert.ok(sprays[0] < -18 && sprays[6] > 18);
});

test("先っぽに当たると、芯より弱い", () => {
  // うんと早いと、同じまっすぐでも先っぽにかする。
  const tip = B.contact(GAME, STRAIGHT - 800);
  near(tip.spray, 0, 5);
  assert.ok(tip.sweet < 0.7 && tip.power < 0.9 * B.contact(GAME, STRAIGHT).power);
});

// --- 野球: 飛んだボール -----------------------------------------------------

test("まっすぐ打って、ばらつきが無ければホームラン", () => {
  const f = B.flight(B.contact(GAME, STRAIGHT), steady);
  assert.equal(f.n, 4);
  assert.ok(Math.max(...f.frames.map((p) => p[2])) > 80, "高く上がる");
});

test("どの結果も出て、ボールは盤の上で止まる", () => {
  const rng = seeded(7);
  const seen = new Set();
  for (let i = 0; i < 1500; i += 1) {
    const c = B.contact(GAME, STRAIGHT - 700 + rng() * 1600);
    if (!c) continue;
    const f = B.flight(c, rng);
    seen.add(f.n);
    const [x, y, z] = f.frames.at(-1);
    assert.equal(z, 0);
    assert.ok(Math.hypot(x - B.HOME.x, y - B.HOME.y) < B.FENCE_R + 160);
    assert.ok(f.durationMs < 6000);
    if (f.n === B.FOUL) assert.ok(Math.abs(Math.atan2(x - B.HOME.x, B.HOME.y - y)) > Math.PI / 4 - 0.01);
  }
  assert.deepEqual([...seen].sort(), [-1, 0, 1, 2, 3, 4]);
});

test("フェンスまで届けばヒット以上。左右へそれた当たりは、ほとんどフェンスの手前で止まる", () => {
  const rng = seeded(11);
  const rate = (from, to) => {
    let reached = 0;
    for (let i = 0; i < 300; i += 1) {
      const f = B.flight(B.contact(GAME, STRAIGHT + from + rng() * (to - from)), rng);
      const [x, y] = f.frames.at(-1);
      const spray = (Math.atan2(x - B.HOME.x, B.HOME.y - y) * 180) / Math.PI;
      if (Math.hypot(x - B.HOME.x, y - B.HOME.y) < B.fenceR(spray) - 12) continue;
      reached += 1;
      assert.ok(f.n !== B.OUT, "フェンスでアウトにならない");
    }
    return reached / 300;
  };
  assert.ok(rate(-120, 120) > 0.95);
  assert.ok(rate(-700, -350) < 0.1);
  assert.ok(rate(350, 800) < 0.1);
});

test("弱いゴロは内野でアウト、穴の上に転がるとアウト", () => {
  const base = { x: 500, y: 990, sweet: 0.5 };
  assert.equal(B.flight({ ...base, spray: 0, power: 0.4 }, steady).n, B.OUT);
  const short = B.flight({ ...base, spray: -15, power: 0.62 }, steady);
  assert.ok(short.pocket && short.n === B.OUT);
});

// --- 野球: 試合 ---------------------------------------------------------------

/** 押してから、次に押せる（か終わる）まで進める。 */
function playOut(g, t, rng) {
  g = B.press(g, t, rng);
  while (g.phase !== "spin" || g.hit) {
    if (g.phase === "done") break;
    g = B.tick(g, (t += 16));
  }
  return [g, t];
}

test("決めた数だけ打つと終わり、点は何塁打かの合計", () => {
  let [g, t] = playOut(GAME, STRAIGHT, steady);
  assert.deepEqual([g.phase, g.score, g.log], ["spin", 4, [4]]);
  [g] = playOut(g, straightFrom(g, t), steady);
  assert.deepEqual([g.phase, g.score, g.log], ["done", 8, [4, 4]]);
});

test("空振りとファウルは打席に数えない", () => {
  const miss = B.press(GAME, STRAIGHT + 3000);
  assert.equal(miss.hit, null);
  assert.equal(B.tick(miss, STRAIGHT + 3500).phase, "spin");
  const late = Array.from({ length: 40 }, (_, i) => STRAIGHT + 600 + i * 10).find((t) => B.press(GAME, t, steady).roll?.n === B.FOUL);
  const [g] = playOut(GAME, late, steady);
  assert.deepEqual([g.phase, g.log], ["spin", []]);
});

test("振っているあいだと、飛んでいるあいだの押しは数えない", () => {
  const g = B.press(GAME, STRAIGHT, steady);
  assert.equal(B.press(g, STRAIGHT + 50), g);
  const flying = B.tick(g, STRAIGHT + 500);
  assert.equal(flying.phase, "flight");
  assert.equal(B.press(flying, STRAIGHT + 900), flying);
});

test("「ずっと」は終わらない", () => {
  let g = B.newGame(0, { ...SET, atBats: 0 });
  let t = 0;
  for (let i = 0; i < 12; i += 1) [g, t] = playOut(g, straightFrom(g, t), steady);
  assert.equal(g.phase, "spin");
  assert.equal(g.log.length, 12);
});

test("途中で円盤の速さを変えても、ボールの位置は跳ばない", () => {
  const g = B.configure(GAME, 1500, { ...SET, spinMs: 12000 });
  near(B.ballAt(g, 1500).x, B.ballAt(GAME, 1500).x, 1e-6);
  near(B.ballAt(g, 1500).y, B.ballAt(GAME, 1500).y, 1e-6);
  assert.equal(B.configure(g, 1600, { ...SET, spinMs: 12000 }), g);
});

// --- ボッチャ -------------------------------------------------------------------

const JACK = { x: 300, y: 300 };
/** その場所を向いたときの、ランプの角度。 */
const toward = ({ x, y }) => (Math.atan2(x - C.TURNTABLE.x, C.TURNTABLE.y - y) * 180) / Math.PI;

test("転がる距離は、どの向きでも同じ", () => {
  for (const angle of [-C.AIM_MAX, -7, 0, 12, C.AIM_MAX]) {
    const [b] = C.roll({ x: 300, y: 20 }, [], angle).balls;
    const exit = C.fromTable(C.RAMP.exit, angle);
    near(Math.hypot(b.x - exit.x, b.y - exit.y), C.ROLL, 3);
    assert.ok(b.x > C.BALL_R - 1 && b.x < C.COURT.w - C.BALL_R + 1 && b.y > C.BALL_R, "線の内側に止まる");
  }
});

test("ランプを下りた速さのまま、転がりはじめる", () => {
  const { frames } = C.roll(JACK, [], 0);
  const rampSpeed = (2 * (C.RAMP.exit + C.RAMP.start)) / (C.DROP_MS / 1000);
  near((frames[0][1][1] - frames[1][1][1]) * C.FPS, rampSpeed, rampSpeed * 0.02);
});

test("首振りは真ん中から右へ、端で折り返す", () => {
  near(C.aimAt(0, 0, 4000), 0, 1e-9);
  near(C.aimAt(1000, 0, 4000), C.AIM_MAX, 1e-9);
  near(C.aimAt(3000, 0, 4000), -C.AIM_MAX, 1e-9);
});

test("玉どうしはぶつかってはじかれ、重ならずに止まる", () => {
  const r = C.roll(JACK, [{ x: 300, y: 420 }], 0);
  assert.ok(r.hits.length > 0);
  assert.ok(r.balls[0].y < 420, "前の玉が押される");
  const [a, b] = r.balls;
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= C.BALL_R * 2 - 1);
});

test("外へ出た玉は無くなり、ジャックが出たら真ん中へ戻る", () => {
  const side = { x: 560, y: 420 };
  const gone = C.roll(JACK, [side], toward(side) - 1);
  assert.equal(gone.balls[0], null);
  assert.ok(gone.balls[1], "投げた玉は残る");
  const edge = C.roll(side, [], toward(side) - 1);
  assert.deepEqual(edge.jack, { x: C.COURT.w / 2, y: C.COURT.h / 2 });
});

test("ジャックは、首振りでねらえて、玉が届く所に置かれる", () => {
  const rng = seeded(3);
  for (let i = 0; i < 200; i += 1) {
    const g = C.newGame(0, { sweepMs: 4600, balls: 3 }, rng);
    const angle = toward(g.jack);
    assert.ok(Math.abs(angle) < C.AIM_MAX);
    const { balls: [b], jack } = C.roll(g.jack, [], angle);
    assert.ok(Math.hypot(b.x - jack.x, b.y - jack.y) < 90, "ジャックを向いて放すと、そばに止まる");
  }
});

test("決めた数だけ投げると終わり、いちばん近い玉が決まる", () => {
  let g = C.newGame(0, { sweepMs: 4600, balls: 3 }, seeded(5));
  let t = 0;
  while (g.phase !== "end") {
    if (g.phase === "aim") g = C.press(g, (t += 700));
    const held = g.angle;
    while (g.phase === "roll") g = C.tick(g, (t += 16));
    if (g.phase === "aim") near(C.aimAt(t, g.aimT0, g.period), held, 1e-6, "ランプは止まった向きから動きだす");
  }
  assert.equal(g.balls.length, 3);
  const d = g.balls.map((b) => (b ? Math.hypot(b.x - g.jack.x, b.y - g.jack.y) : Infinity));
  assert.equal(d[g.best], Math.min(...d));
  assert.equal(C.closest(JACK, [null, null]), -1);
});

test("コマの間はつないで見せる", () => {
  assert.deepEqual(C.frameAt([[[0, 0], null], [[10, 20], null]], 0.5), [{ x: 5, y: 10 }, null]);
  assert.deepEqual(C.frameAt([[[0, 0]], [[10, 20]]], 99), [{ x: 10, y: 20 }]);
});

// --- 音 -------------------------------------------------------------------

test("効果音の波形は、大きさがそろい、始まりも終わりも「プツッ」と鳴らない", () => {
  for (const [name, make] of Object.entries(SOUNDS)) {
    const channels = make();
    near(Math.max(...channels.map((c) => c.reduce((m, v) => Math.max(m, Math.abs(v)), 0))), 1, 1e-5, name);
    if (name === "rumble") continue; // くり返して使う音
    for (const c of channels) assert.ok(Math.abs(c[0]) < 0.3 && c.at(-1) === 0, name);
  }
  // くり返しのつなぎ目に、段差が無い
  const [r] = SOUNDS.rumble();
  assert.ok(Math.abs(r[0] - r.at(-1)) < 0.1);
});

// --- 設定・文字 -------------------------------------------------------------------

test("スライダーの位置と速さは行き来でき、速さに比例する", () => {
  for (const range of [B.SPIN_RANGE, C.SWEEP_RANGE]) {
    near(periodAt(range, 0), range.slow, 1e-6);
    near(periodAt(range, 1), range.fast, 1e-6);
    for (let i = 0; i <= 100; i += 1) assert.equal(Math.round(positionOf(range, periodAt(range, i / 100)) * 100), i);
    near(1 / periodAt(range, 0.5), (1 / range.slow + 1 / range.fast) / 2, 1e-9);
  }
});

test("設定は変えたものだけ保存し、壊れていれば初期値に戻る", () => {
  updatePrefs({ atBats: 10 });
  updatePrefs({ volume: "large" });
  updatePrefs({ volume: DEFAULTS.volume });
  assert.deepEqual(JSON.parse([...saved.values()][0]), { atBats: 10 });
  assert.equal(loadPrefs().atBats, 10);
  saved.set([...saved.keys()][0], "{こわれた");
  assert.deepEqual(loadPrefs(), { ...DEFAULTS });
});

test("ふりがなは、読み上げから外す", () => {
  assert.equal(rb("野球[やきゅう]"), '<span class="rb"><ruby>野球<rt aria-hidden="true">やきゅう</rt></ruby></span>');
});
