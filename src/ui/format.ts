export const f0 = (x: number) => (Number.isFinite(x) ? Math.round(x).toString() : '–');
export const pct = (x: number) => `${Math.round(x * 100)}%`;
export const signedPct = (x: number) => `${x > 0 ? '+' : ''}${Math.round(x * 100)}%`;
