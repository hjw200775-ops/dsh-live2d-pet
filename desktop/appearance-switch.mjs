const SHAPES = new Set(["default", "type1", "type2"]);
const APPEARANCES = new Set(["original", "festive"]);

function checkLook(input) {
  if (input === null || typeof input !== "object") {
    throw new TypeError("look must be an object of {shape, appearance}");
  }
  const hasOwn = (key) => Object.prototype.hasOwnProperty.call(input, key);
  if (Object.keys(input).length !== 2 || !hasOwn("shape") || !hasOwn("appearance")) {
    throw new TypeError("look must have exactly keys: shape, appearance");
  }
  if (!SHAPES.has(input.shape)) {
    throw new RangeError(`unknown shape: ${String(input.shape)}`);
  }
  if (!APPEARANCES.has(input.appearance)) {
    throw new RangeError(`unknown appearance: ${String(input.appearance)}`);
  }
  return Object.freeze({ shape: input.shape, appearance: input.appearance });
}

export function createAppearanceSwitch({ getActive, stage, show, save, onCleanupError }) {
  let tail = Promise.resolve();
  let poisoned = null;

  function enqueue(task) {
    const run = tail.then(task, task);
    tail = run.then(noop, noop);
    return run;
  }

  function noop() {}

  function reportCleanup(err) {
    if (typeof onCleanupError !== "function") return;
    try {
      onCleanupError(err);
    } catch {
      // cleanup reporting must never surface as a commit failure
    }
  }

  async function disposeInactive(handle) {
    try {
      if (handle && typeof handle.dispose === "function") await handle.dispose();
    } catch (err) {
      reportCleanup(err);
    }
  }

  async function commit(target) {
    if (poisoned) {
      throw new Error("coordinator is poisoned after a failed rollback; recreate it", { cause: poisoned });
    }
    const previous = getActive();
    if (previous.look.shape === target.shape && previous.look.appearance === target.appearance) {
      return { look: { ...target } };
    }
    let candidate;
    try {
      candidate = await stage(target);
    } catch (err) {
      // staging failed before any presented state changed; safe to rethrow
      throw err;
    }
    if (candidate === null || (typeof candidate !== "object" && typeof candidate !== "function")) {
      throw new TypeError("stage must resolve to a non-null handle object");
    }
    if (candidate === previous.handle) {
      // duplicate of the live handle: never show or dispose it as a candidate
      throw new TypeError("stage returned the currently active handle");
    }
    try {
      await show(candidate, target);
      await save(target);
    } catch (err) {
      try {
        await show(previous.handle, previous.look);
      } catch (rollbackErr) {
        // visible state is uncertain: retain the candidate, never destroy it,
        // halt the queue, and refuse further work until the owner recreates us
        poisoned = new AggregateError([err, rollbackErr], "rollback failed; candidate retained");
        throw poisoned;
      }
      await disposeInactive(candidate);
      throw err;
    }
    await disposeInactive(previous.handle);
    return { look: { ...target } };
  }

  function select(look) {
    let target;
    try {
      target = checkLook(look);
    } catch (err) {
      return Promise.reject(err);
    }
    return enqueue(() => commit(target));
  }

  function restore() {
    return enqueue(async () => {
      const current = getActive().look;
      return commit(checkLook({ shape: current.shape, appearance: "original" }));
    });
  }

  function flush() {
    return tail;
  }

  return { select, restore, flush };
}
