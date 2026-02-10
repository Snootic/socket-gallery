import { Store } from "../lib/store";

export interface Notice {
  id: number;
  text: string;
}

export const notices = new Store<Notice | null>(null);

let counter = 0;
export const notify = (text: string) => notices.set({ id: ++counter, text });
