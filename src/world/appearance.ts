export interface Look {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  eyes: string;
  hairStyle: 0 | 1 | 2;
}

const SKINS = ["#f5d0b0", "#e8b98f", "#d29a6a", "#b57a4e", "#8d5a38", "#6b4226", "#ffe0c8"];
const HAIRS = ["#1b1410", "#3b2616", "#6a4125", "#a56b2f", "#d9b45a", "#c2512a", "#8a8a8a", "#2d3a8c", "#8a2d8c", "#1f8a5b"];
const EYES = ["#2b4c7e", "#3a2a1a", "#2e6b3a", "#555555", "#6b3fa0"];

const HEX = /^#[0-9a-f]{6}$/i;

const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

function hsl(h: number, s: number, l: number): string {
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    const c = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(c * 255)
      .toString(16)
      .padStart(2, "0");
  };
  return `#${f(0)}${f(8)}${f(4)}`;
}

export function randomLook(): Look {
  const hue = Math.random() * 360;
  return {
    skin: pick(SKINS),
    hair: pick(HAIRS),
    shirt: hsl(hue, 0.55 + Math.random() * 0.3, 0.4 + Math.random() * 0.2),
    pants: hsl((hue + 120 + Math.random() * 120) % 360, 0.3 + Math.random() * 0.4, 0.22 + Math.random() * 0.18),
    eyes: pick(EYES),
    hairStyle: pick([0, 1, 2] as const),
  };
}

export const DEFAULT_LOOK: Look = {
  skin: "#d29a6a",
  hair: "#3b2616",
  shirt: "#8a8a8a",
  pants: "#3a3a4a",
  eyes: "#3a2a1a",
  hairStyle: 0,
};

export function parseLook(v: unknown): Look | null {
  if (typeof v !== "object" || v === null) return null;
  const o = v as Record<string, unknown>;
  const colors = {} as Record<"skin" | "hair" | "shirt" | "pants" | "eyes", string>;
  for (const key of ["skin", "hair", "shirt", "pants", "eyes"] as const) {
    const value = o[key];
    if (typeof value !== "string" || !HEX.test(value)) return null;
    colors[key] = value;
  }
  if (o.hairStyle !== 0 && o.hairStyle !== 1 && o.hairStyle !== 2) return null;
  return { ...colors, hairStyle: o.hairStyle };
}
