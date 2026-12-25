// 速さのスライダー。値は1周（1往復）の ms、範囲は { slow, fast }（ms）。
// 位置（0 = 遅い、1 = 速い）は ms ではなく速さ（1/ms）に比例させる。
// ms に比例させると、速い側で少し動かしただけで大きく速くなってしまう。

export const positionOf = ({ slow, fast }, ms) => (1 / ms - 1 / slow) / (1 / fast - 1 / slow);

export const periodAt = ({ slow, fast }, position) => 1 / (1 / slow + position * (1 / fast - 1 / slow));
