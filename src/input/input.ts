import { createContext, useContext } from "react";
import { Store } from "../lib/store";

const TEXT_INPUT = "input, textarea, select, [contenteditable='true']";

export const uiState = new Store({ inventoryOpen: false });

export class Input {
  readonly #keys = new Set<string>();
  readonly #pressHandlers = new Map<string, Set<() => void>>();
  readonly #clickHandlers = new Set<(button: number) => void>();

  readonly moveAxis = { x: 0, y: 0 };
  #lookX = 0;
  #lookY = 0;
  #wheel = 0;
  #canvas: HTMLCanvasElement | null = null;

  get locked(): boolean {
    return this.#canvas !== null && document.pointerLockElement === this.#canvas;
  }

  down(code: string): boolean {
    return this.#keys.has(code);
  }

  takeLook(): [number, number] {
    const look: [number, number] = [this.#lookX, this.#lookY];
    this.#lookX = this.#lookY = 0;
    return look;
  }

  takeWheel(): number {
    const wheel = this.#wheel;
    this.#wheel = 0;
    return wheel;
  }

  addLook(dx: number, dy: number): void {
    this.#lookX += dx;
    this.#lookY += dy;
  }

  addWheel(delta: number): void {
    this.#wheel += delta;
  }

  hold(code: string, on: boolean): void {
    if (!on) {
      this.#keys.delete(code);
    } else if (!this.#keys.has(code)) {
      this.#keys.add(code);
      this.#pressHandlers.get(code)?.forEach((handler) => handler());
    }
  }

  tap(code: string): void {
    this.#pressHandlers.get(code)?.forEach((handler) => handler());
  }

  click(button: number): void {
    this.#clickHandlers.forEach((handler) => handler(button));
  }

  onPress(code: string, handler: () => void): () => void {
    let set = this.#pressHandlers.get(code);
    if (!set) this.#pressHandlers.set(code, (set = new Set()));
    set.add(handler);
    return () => {
      set.delete(handler);
    };
  }

  onClick(handler: (button: number) => void): () => void {
    this.#clickHandlers.add(handler);
    return () => {
      this.#clickHandlers.delete(handler);
    };
  }

  attach(canvas: HTMLCanvasElement): () => void {
    this.#canvas = canvas;

    const typing = (target: EventTarget | null) => target instanceof Element && target.matches(TEXT_INPUT);

    const onKeyDown = (e: KeyboardEvent) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (uiState.get().inventoryOpen && !this.locked) return;
      if (e.code === "Space" || e.code.startsWith("Arrow")) e.preventDefault();
      if (!this.#keys.has(e.code)) {
        this.#keys.add(e.code);
        this.#pressHandlers.get(e.code)?.forEach((handler) => handler());
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      this.#keys.delete(e.code);
    };
    const reset = () => {
      this.#keys.clear();
      this.#lookX = this.#lookY = this.#wheel = 0;
    };
    const onMouseMove = (e: MouseEvent) => {
      if (!this.locked) return;
      this.#lookX += e.movementX;
      this.#lookY += e.movementY;
    };
    const onWheel = (e: WheelEvent) => {
      if (!this.locked) return;
      e.preventDefault();
      this.#wheel += e.deltaY;
    };
    const onMouseDown = (e: MouseEvent) => {
      if (!this.locked) {
        if (e.button === 0) void canvas.requestPointerLock?.()?.catch?.(() => {});
        return;
      }
      this.#clickHandlers.forEach((handler) => handler(e.button));
    };
    const onContextMenu = (e: Event) => e.preventDefault();

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", reset);
    document.addEventListener("pointerlockchange", reset);
    window.addEventListener("mousemove", onMouseMove);
    canvas.addEventListener("wheel", onWheel, { passive: false });
    canvas.addEventListener("mousedown", onMouseDown);
    canvas.addEventListener("contextmenu", onContextMenu);

    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", reset);
      document.removeEventListener("pointerlockchange", reset);
      window.removeEventListener("mousemove", onMouseMove);
      canvas.removeEventListener("wheel", onWheel);
      canvas.removeEventListener("mousedown", onMouseDown);
      canvas.removeEventListener("contextmenu", onContextMenu);
      this.#canvas = null;
      reset();
    };
  }
}

export const InputContext = createContext<Input>(null!);
export const useInput = () => useContext(InputContext);
