import { Store } from "../lib/store";

export type InteractionTarget = { kind: "artwork"; id: string } | { kind: "placed"; key: string } | null;

export const interactionTarget = new Store<InteractionTarget>(null);

export function sameTarget(a: InteractionTarget, b: InteractionTarget): boolean {
  if (a === b) return true;
  if (!a || !b || a.kind !== b.kind) return false;
  return a.kind === "artwork" ? a.id === (b as typeof a).id : a.key === (b as typeof a).key;
}
