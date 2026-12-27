/**
 * @typedef {Object} PointerEvent
 * @property {string} type - The type of the pointer event (e.g., "pointerdown", "pointerup", "pointermove", "blur", "pointercancel", "lostpointercapture").
 * @property {number | null} pointerId - The ID of the pointer.
 * @property {number} [button] - The button pressed (0 for left, 1 for middle, 2 for right).
 */

/**
 * Determines the action based on the active pointer ID and the incoming event.
 *
 * @param {number | null} active - The currently active pointer ID or null if none is active.
 * @param {PointerEvent} event - The incoming pointer event.
 * @returns {"ignore" | "cancel" | "release"} The determined action string.
 */
export function finishActivePointer(active, event) {
  if (active === null) {
    return "ignore";
  }

  // Case 1: Blur event
  if (event.type === "blur") {
    return "cancel";
  }

  // Case 2: Pointer ID mismatch
  if (event.pointerId !== active) {
    return "ignore";
  }

  // At this point, active is a valid ID, and event.pointerId === active

  // Case 3: Pointerup event
  if (event.type === "pointerup") {
    if (event.button === 0) {
      return "release";
    }
    return "ignore";
  }

  // Case 4: Pointercancel or lostpointercapture
  if (event.type === "pointercancel" || event.type === "lostpointercapture") {
    return "cancel";
  }

  // Case 5: Ordinary pointermove, pointerdown, or any other type
  return "ignore";
}
