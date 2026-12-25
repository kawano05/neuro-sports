// ふりがな。`打[う]つ` → <ruby>打<rt>う</rt></ruby>つ
// rt は読み上げから外す（VoiceOver が本文と読みの両方を読むため）。
// 1つの span に入れるのは、横並び（flex）の中でも、ふりがなの付いた字だけ下にずれないようにするため。
export const rb = (text) =>
  `<span class="rb">${text.replace(/([^\s[\]]+?)\[([^\]]+)\]/g, '<ruby>$1<rt aria-hidden="true">$2</rt></ruby>')}</span>`;

/** 野球の結果（baseball.js の n）。 */
export const HIT_LABELS = { "-1": "ファウル", 0: "アウト", 1: "ヒット", 2: "ツーベース", 3: "スリーベース", 4: "ホームラン" };
