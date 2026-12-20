// 速さのスライダーの計算（設定の画面・遊び・光るボタンで共通）。
//
// 値は「1周（1往復）にかかる ms」。範囲は { slow: いちばん遅い ms, fast: いちばん速い ms }。
// スライダーの位置（0 = 遅い、1 = 速い）は、ms ではなく速さ（1/ms）に比例させる。
// ms に比例させると、速い側で少し動かしただけで大きく速くなってしまう
// （前のボタンの段も、速さでほぼ同じ間に並べていた）。

/**
 * ms をこの刻みにそろえる。100ms だと速い側で粗すぎる
 * （光の速さ 1.2秒の近くでは、100ms がスライダーの13%ぶんになり、つまみが跳ぶ）。
 */
export const SPEED_STEP_MS = 10;

/** ms を範囲に収めて、刻みにそろえる。数でなければ null。 */
export function clampPeriod(range, ms) {
  const n = Number(ms);
  if (typeof ms === "boolean" || ms === null || ms === "" || !Number.isFinite(n)) return null;
  const rounded = Math.round(n / SPEED_STEP_MS) * SPEED_STEP_MS;
  return Math.min(range.slow, Math.max(range.fast, rounded));
}

/** ms → スライダーの位置（0〜1）。 */
export function positionOf(range, ms) {
  const v = clampPeriod(range, ms) ?? range.slow;
  const lo = 1 / range.slow;
  const hi = 1 / range.fast;
  return (1 / v - lo) / (hi - lo);
}

/** スライダーの位置（0〜1）→ ms。 */
export function periodAt(range, position) {
  const p = Math.min(1, Math.max(0, Number(position) || 0));
  const lo = 1 / range.slow;
  const hi = 1 / range.fast;
  return clampPeriod(range, 1 / (lo + p * (hi - lo)));
}

/**
 * 設定の値 → ms。前の段（"slow" などの名前）で保存されたものは、表 legacy で読みかえる。
 * どちらでもなければ fallback。
 */
export function periodFrom(range, value, legacy = {}, fallback) {
  if (typeof value === "string" && Object.hasOwn(legacy, value)) return legacy[value];
  return clampPeriod(range, value) ?? fallback;
}
