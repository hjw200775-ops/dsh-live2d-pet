const TAU_FAST_MS = 48;
const TAU_SLOW_MS = 96;
const MAX_GAP_MS = 125;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

export function createDampedFollow() {
  let initialized = false;
  let prevMs = 0;
  let fast = 0;
  let slow = 0;

  function reset() {
    initialized = false;
    prevMs = 0;
    fast = 0;
    slow = 0;
  }

  return function step(nowMs, input, reduceMotion = false) {
    if (reduceMotion || !Number.isFinite(nowMs) || !Number.isFinite(input)) {
      reset();
      return 0;
    }

    const clampedInput = clamp(input, -1, 1);

    if (!initialized) {
      initialized = true;
      prevMs = nowMs;
      fast = clampedInput;
      slow = clampedInput;
      return 0;
    }

    const dt = nowMs - prevMs;
    if (dt <= 0 || dt > MAX_GAP_MS) {
      reset();
      return 0;
    }

    prevMs = nowMs;
    const alphaFast = 1 - Math.exp(-dt / TAU_FAST_MS);
    const alphaSlow = 1 - Math.exp(-dt / TAU_SLOW_MS);

    fast += (clampedInput - fast) * alphaFast;
    slow += (clampedInput - slow) * alphaSlow;

    return clamp(fast - slow, -1, 1);
  };
}
