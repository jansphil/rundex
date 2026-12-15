const INK_COLORS = ["#9e302d", "#2c654e", "#285184", "#272525"] as const;

export interface StampImpression {
  color: string;
  /** Percentage of the stamp area in each direction. */
  offsetX: number;
  offsetY: number;
  /** Degrees clockwise. */
  tilt: number;
}

function hash(value: string): number {
  let result = 2166136261;
  for (const character of value) {
    result = Math.imul(result ^ character.codePointAt(0)!, 16777619);
  }
  result ^= result >>> 16;
  result = Math.imul(result, 0x45d9f3b);
  return (result ^ (result >>> 16)) >>> 0;
}

export function stampImpression(clubName: string, runnerId: string): StampImpression {
  function variation(axis: string, limit: number): number {
    const fraction = (hash(JSON.stringify([clubName, runnerId, axis])) % 1001) / 500 - 1;
    return Math.round(limit * fraction * 100) / 100;
  }

  return {
    color: INK_COLORS[hash(clubName) % INK_COLORS.length],
    offsetX: variation("x", 4),
    offsetY: variation("y", 4),
    tilt: variation("tilt", 6),
  };
}
