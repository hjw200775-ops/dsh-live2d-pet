import { createAppearanceSwitch } from "./appearance-switch.mjs";

const SHAPES = ["default", "type1", "type2"];
const APPEARANCES = ["original", "festive"];

const copy = (look) => ({ shape: look.shape, appearance: look.appearance });

export function createLookOptions({ shape, theme, write, onState, onError } = {}) {
  let look = {
    shape: SHAPES.includes(shape) ? shape : "default",
    appearance: APPEARANCES.includes(theme) ? theme : "original",
  };
  let renderShape = look.shape;
  let ready = false;
  let busy = false;
  let warning = null;
  let active = null;
  let coordinator = null;
  let bound = false;
  let transient = false;

  const getState = () => ({ look: copy(look), ready, busy, warning });

  const emit = () => {
    try { if (onState) onState(getState()); } catch { /* contained */ }
  };

  const warn = (message) => {
    warning = message;
    emit();
    try { if (onError) onError(message); } catch { /* contained */ }
  };

  const clearWarning = () => {
    if (warning !== null) {
      warning = null;
      emit();
    }
  };

  const isValidTarget = (target) =>
    target != null &&
    typeof target === "object" &&
    SHAPES.includes(target.shape) &&
    APPEARANCES.includes(target.appearance);

  async function bindLooks({ stage, show, initialHandle, unavailable } = {}) {
    if (typeof write !== "function") {
      throw new TypeError("write must be a function");
    }
    if (typeof stage !== "function" || typeof show !== "function" || initialHandle == null) {
      throw new TypeError("bindLooks requires stage, show, and initialHandle");
    }
    if (bound) return copy(look);
    bound = true;
    if (unavailable) {
      look = { ...look, appearance:'original' };
    }
    active = { look: copy(look), handle: initialHandle };
    coordinator = createAppearanceSwitch({
      getActive: () => active,
      stage: (target) => stage(target),
      show: async (handle, target) => {
        renderShape = target.shape;
        await show(handle, target);
        active = { look: copy(target), handle };
      },
      save: async (target) => {
        if (!transient) await write(copy(target));
        look = copy(target);
      },
    });
    renderShape = look.shape;
    ready = true;
    busy = false;
    if (unavailable) warn('unavailable');
    else { warning = null; emit(); }
    return copy(look);
  }

  function choose(target, temporary = false) {
    if (!isValidTarget(target)) {
      warn("invalid");
      return Promise.resolve(null);
    }
    if (!ready || busy) {
      clearWarning();
      return Promise.resolve(null);
    }
    transient = temporary;
    return apply(copy(target));
  }

  async function apply(next) {
    clearWarning();
    busy = true;
    emit();
    try {
      await coordinator.select(next);
      busy = false;
      emit();
      return copy(look);
    } catch (err) {
      busy = false;
      if (err instanceof AggregateError) {
        ready = false;
        warn("uncertain");
        return null;
      }
      renderShape = look.shape;
      warn("failed");
      return null;
    }
  }

  return {
    get look() { return copy(look); },
    setOriginalShape(shape) {
      if (busy || look.appearance !== 'original' || !SHAPES.includes(shape)) return false;
      look.shape = renderShape = shape;
      if (active) active.look.shape = shape;
      return true;
    },
    get renderShape() { return renderShape; },
    get state() { return getState(); },
    bindLooks,
    choose,
  };
}
