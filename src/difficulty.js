// Normal matches the Familiar's original pacing and prices.
export const DIFFICULTIES = {
  normal: { label: "Normal", mobs: 1, health: 1, interval: 1, prices: 1 },
  easy: { label: "Easy", mobs: 0.78, health: 0.75, interval: 1.28, prices: 0.75 },
  midhard: { label: "Mid-hard", mobs: 1.18, health: 1.22, interval: 0.82, prices: 1 },
  hard: { label: "Hard", mobs: 1.18, health: 1.45, interval: 0.68, prices: 1.3, ammo: true },
  hardcore: { label: "Hardcore", mobs: 1.18, health: 1.45, interval: 0.68, prices: 1.3,
    ammo: true, permadeath: true },
};
export const difficulty = (s) => Object.hasOwn(DIFFICULTIES, s?.difficulty) ? DIFFICULTIES[s.difficulty] : DIFFICULTIES.normal;
export const shopPrice = (s, price) => Math.max(1, Math.round(price * difficulty(s).prices));

