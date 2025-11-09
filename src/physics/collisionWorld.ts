export interface BoxCollider {
  id: string;
  cx: number;
  cz: number;

  hx: number;
  hz: number;

  yaw: number;
  y0: number;
  y1: number;
}

export interface PreparedCollider extends BoxCollider {
  cos: number;
  sin: number;
}

export class CollisionWorld {
  readonly #colliders = new Map<string, PreparedCollider>();

  set(collider: BoxCollider): void {
    this.#colliders.set(collider.id, {
      ...collider,
      cos: Math.cos(collider.yaw),
      sin: Math.sin(collider.yaw),
    });
  }

  delete(id: string): void {
    this.#colliders.delete(id);
  }

  values(): IterableIterator<PreparedCollider> {
    return this.#colliders.values();
  }

  overlapsBox(box: BoxCollider, ignoreId?: string): boolean {
    for (const c of this.#colliders.values()) {
      if (c.id !== ignoreId && boxesOverlap(box, c)) return true;
    }
    return false;
  }
}

const SURFACE_TOLERANCE = 0.02;

export function boxesOverlap(a: BoxCollider, b: BoxCollider): boolean {
  if (a.y1 <= b.y0 + SURFACE_TOLERANCE || a.y0 >= b.y1 - SURFACE_TOLERANCE) return false;

  const axes: [number, number][] = [
    [Math.cos(a.yaw), -Math.sin(a.yaw)],
    [Math.sin(a.yaw), Math.cos(a.yaw)],
    [Math.cos(b.yaw), -Math.sin(b.yaw)],
    [Math.sin(b.yaw), Math.cos(b.yaw)],
  ];
  const radius = (c: BoxCollider, [ax, az]: [number, number]) => {
    const cx = Math.cos(c.yaw);
    const sx = Math.sin(c.yaw);

    return c.hx * Math.abs(ax * cx - az * sx) + c.hz * Math.abs(ax * sx + az * cx);
  };
  for (const axis of axes) {
    const distance = Math.abs((b.cx - a.cx) * axis[0] + (b.cz - a.cz) * axis[1]);
    if (distance >= radius(a, axis) + radius(b, axis)) return false;
  }
  return true;
}

export function circlePush(c: PreparedCollider, x: number, z: number, r: number): [number, number] | null {
  const dx = x - c.cx;
  const dz = z - c.cz;

  const lx = dx * c.cos - dz * c.sin;
  const lz = dx * c.sin + dz * c.cos;

  const qx = Math.max(-c.hx, Math.min(c.hx, lx));
  const qz = Math.max(-c.hz, Math.min(c.hz, lz));
  const ex = lx - qx;
  const ez = lz - qz;
  const d2 = ex * ex + ez * ez;
  if (d2 >= r * r) return null;

  let px: number;
  let pz: number;
  if (d2 > 1e-12) {
    const d = Math.sqrt(d2);
    const k = (r - d) / d;
    px = ex * k;
    pz = ez * k;
  } else {
    const penX = c.hx - Math.abs(lx);
    const penZ = c.hz - Math.abs(lz);
    if (penX < penZ) {
      px = (lx < 0 ? -1 : 1) * (penX + r);
      pz = 0;
    } else {
      px = 0;
      pz = (lz < 0 ? -1 : 1) * (penZ + r);
    }
  }

  return [px * c.cos + pz * c.sin, -px * c.sin + pz * c.cos];
}
