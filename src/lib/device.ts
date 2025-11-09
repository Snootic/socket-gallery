export const isTouch = typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
export const LOW_POWER = isTouch;
