import { createDampedFollow } from "./damped-follow.mjs";

export function bindSecondaryMotion({ ids, minimumValues, maximumValues, read, write, drivers, channels }) {
  if (!Array.isArray(ids) || !Array.isArray(minimumValues) || !Array.isArray(maximumValues) || typeof read !== "function" || typeof write !== "function") {
    return () => {};
  }
  const drv = Array.isArray(drivers)
    ? drivers.map(([id, g]) => [ids.indexOf(id), g]).filter(([i, g]) => i !== -1 && Number.isFinite(g))
    : [];
  const tgt = Array.isArray(channels)
    ? channels.map(([id, g]) => {
        const i = ids.indexOf(id);
        const min = minimumValues[i], max = maximumValues[i];
        return i !== -1 && Number.isFinite(g) && Number.isFinite(min) && Number.isFinite(max) && max >= min
          ? [i, g, min, max, (max - min) * 0.5]
          : null;
      }).filter(Boolean)
    : [];
  const follow = createDampedFollow();

  return function frame(nowMs, reduceMotion = false) {
    if (!Number.isFinite(nowMs)) return;
    let sum = 0;
    for (let k = 0; k < drv.length; k++) {
      const v = read(drv[k][0]);
      if (!Number.isFinite(v)) return;
      sum += v * drv[k][1];
    }
    if (!Number.isFinite(sum)) return;
    const transient = follow(nowMs, sum, reduceMotion);
    if (!transient || !Number.isFinite(transient)) return;
    for (let k = 0; k < tgt.length; k++) {
      const [i, g, min, max, half] = tgt[k];
      const cur = read(i);
      if (!Number.isFinite(cur)) continue;
      const next = cur + g * transient * half;
      if (Number.isFinite(next)) write(i, Math.min(max, Math.max(min, next)));
    }
  };
}
