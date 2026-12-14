export function stepRng(state: number): { value: number; nextState: number } {
  let t = (state + 0x6d2b79f5) | 0;
  let nextState = t;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  const value = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  return { value, nextState };
}

export function nextFloat(rngState: number): { value: number; rngState: number } {
  const res = stepRng(rngState);
  return { value: res.value, rngState: res.nextState };
}

export function nextInt(
  rngState: number,
  minInclusive: number,
  maxInclusive: number,
): { value: number; rngState: number } {
  const { value, nextState } = stepRng(rngState);
  const span = maxInclusive - minInclusive + 1;
  return {
    value: minInclusive + Math.floor(value * span),
    rngState: nextState,
  };
}

export function pickRandom<T>(
  rngState: number,
  items: readonly T[],
): { item: T; rngState: number } {
  const { value, rngState: nextState } = nextInt(rngState, 0, items.length - 1);
  return { item: items[value], rngState: nextState };
}
