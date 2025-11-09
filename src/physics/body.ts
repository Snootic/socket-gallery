import { circlePush, type CollisionWorld } from "./collisionWorld";

export interface Body {
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
}

export interface BodyShape {
  radius: number;
  height: number;
  stepHeight: number;
  gravity: number;

  ceiling: number;
}

const EPS = 1e-4;
const MAX_FALL_SPEED = 40;

export function stepBody(body: Body, dx: number, dz: number, dt: number, world: CollisionWorld, shape: BodyShape): void {
  const { radius: r, height: h } = shape;

  body.vy = Math.max(-MAX_FALL_SPEED, body.vy - shape.gravity * dt);
  let ny = body.y + body.vy * dt;
  let grounded = false;

  if (ny <= 0) {
    ny = 0;
    if (body.vy < 0) body.vy = 0;
    grounded = true;
  }
  if (ny + h > shape.ceiling) {
    ny = shape.ceiling - h;
    if (body.vy > 0) body.vy = 0;
  }
  for (const c of world.values()) {
    if (!circlePush(c, body.x, body.z, r)) continue;
    if (body.y >= c.y1 - EPS && ny <= c.y1) {
      ny = c.y1;
      if (body.vy < 0) body.vy = 0;
      grounded = true;
    } else if (body.y + h <= c.y0 + EPS && ny + h > c.y0) {
      ny = c.y0 - h;
      if (body.vy > 0) body.vy = 0;
    }
  }
  body.y = ny;

  body.x += dx;
  body.z += dz;
  for (let pass = 0; pass < 3; pass++) {
    let moved = false;
    for (const c of world.values()) {
      if (body.y >= c.y1 - EPS || body.y + h <= c.y0 + EPS) continue;
      const push = circlePush(c, body.x, body.z, r);
      if (!push) continue;
      if (c.y1 - body.y <= shape.stepHeight) {
        body.y = c.y1;
        if (body.vy < 0) body.vy = 0;
        grounded = true;
        continue;
      }
      body.x += push[0];
      body.z += push[1];
      moved = true;
    }
    if (!moved) break;
  }

  body.grounded = grounded;
}
