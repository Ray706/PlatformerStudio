/**
 * Unified Physics Core for PlatformerStudio.
 * Implements SAT (Separating Axis Theorem) and Epsilon padding for precision.
 */
export class PhysicsCore {
  static EPSILON = 0.0001;

  static isMovingWithGravity(ent, axis, velocity) {
    const gravity = ent.gravityVector;
    if (!gravity) return axis === 'y' ? velocity >= 0 : false;
    const component = axis === 'x' ? gravity.x : gravity.y;
    // A resting entity has zero velocity on the gravity axis but is still
    // grounded. Treat zero as gravity-facing so multi-step updates do not
    // clear grounded on the follow-up contact check.
    return Math.abs(component) > this.EPSILON && velocity * component >= -this.EPSILON;
  }

  static isSolidShape(flags) {
    return !!flags?.shape && flags.shape !== 'none';
  }

  static getHalfBoxBounds(shape, tileX, tileY, ts) {
    const left = tileX * ts;
    const top = tileY * ts;
    const half = ts * 0.5;
    if (shape === 'half_box_horizontal_top') return { left, top, right: left + ts, bottom: top + half };
    if (shape === 'half_box_horizontal_bottom') return { left, top: top + half, right: left + ts, bottom: top + ts };
    if (shape === 'half_box_vertical_left') return { left, top, right: left + half, bottom: top + ts };
    if (shape === 'half_box_vertical_right') return { left: left + half, top, right: left + ts, bottom: top + ts };
    return null;
  }

  static update(ent, map, dt, tileSize, getTileFlagsFn) {
    const ts = Math.max(1, tileSize);
    if (ent.gravityVector) ent.grounded = false;
    const speed = Math.sqrt(ent.vx * ent.vx + ent.vy * ent.vy);
    // R112: Cap steps to prevent infinite loops from zero-size tiles or extreme speeds
    const steps = Math.min(100, Math.ceil((speed * dt) / (ts * 0.5)) || 1);
    const sdt = dt / steps;

    for (let i = 0; i < steps; i++) {
      ent.y += ent.vy * sdt;
      this.resolveVertical(ent, ts, getTileFlagsFn);
      ent.x += ent.vx * sdt;
      this.resolveHorizontal(ent, ts, getTileFlagsFn);
    }
  }

  static resolveVertical(ent, ts, getTileFlagsFn) {
    const l = Math.floor(ent.x / ts);
    const r = Math.floor((ent.x + ent.w - this.EPSILON) / ts);
    const m = Math.floor((ent.x + ent.w * 0.5) / ts);
    const midX = ent.x + ent.w * 0.5;

    if (ent.vy >= 0) {
      const b = Math.floor((ent.y + ent.h) / ts);
      let groundY = Infinity;
      let hit = false;
      
      for (const cx of [l, r, m]) {
        const flags = getTileFlagsFn(cx, b);
        if (!flags) continue;
        if (flags.solid === false && !this.isSolidShape(flags)) continue;
        if (flags.climbable) continue;

        const bounds = this.getHalfBoxBounds(flags.shape, cx, b, ts);
        if (bounds && (ent.x + ent.w <= bounds.left + this.EPSILON || ent.x >= bounds.right - this.EPSILON)) continue;
        
        if (flags.overlapX && (ent.x + ent.w <= flags.leftX + this.EPSILON || ent.x >= flags.rightX - this.EPSILON)) continue;
        let surface = b * ts;
        if (flags.surfaceY !== undefined) {
          surface = flags.surfaceY;
        } else {
          const relX = ((midX % ts) + ts) % ts; // R111: Safe modulo for negative coordinates
          if (bounds) surface = bounds.top;
          else if (flags.shape === 'slope_up') surface = (b + 1 - relX / ts) * ts;
          else if (flags.shape === 'slope_down') surface = (b + relX / ts) * ts;
          else if (flags.shape === 'circle') {
            const rx = (((midX % ts) + ts) % ts) - ts/2;
            surface = b * ts + (ts/2 - Math.sqrt(Math.max(0, (ts/2)**2 - rx**2)));
          }
        }

        // R126: Pass-through (one-way) collision only triggers if entity is above the surface
        if (flags.passThrough && ent.y + ent.h > surface + 10) continue;

        if (ent.y + ent.h >= surface - this.EPSILON) {
          groundY = Math.min(groundY, surface);
          hit = true;
        }
      }
      if (hit) {
        ent.y = groundY - ent.h;
        const movingWithGravity = this.isMovingWithGravity(ent, 'y', ent.vy);
        ent.vy = 0;
        ent.grounded = movingWithGravity || (!ent.gravityVector && ent.vy >= 0);
      } else {
        const atTopGravitySurface = ent.gravityVector?.y < -this.EPSILON &&
          ent.y <= this.EPSILON * 4;
        if (atTopGravitySurface) ent.grounded = true;
        else if (!ent.gravityVector || Math.abs(ent.gravityVector.y) > this.EPSILON) ent.grounded = false;
      }
    } else {
      const t = Math.floor(ent.y / ts);
      for (const cx of [l, r, m]) {
        const flags = getTileFlagsFn(cx, t);
        const canLandOnRotatedOneWay = ent.gravityVector?.y < -this.EPSILON;
        if (flags && (flags.solid !== false || this.isSolidShape(flags)) &&
            (!flags.passThrough || canLandOnRotatedOneWay)) {
          const bounds = this.getHalfBoxBounds(flags.shape, cx, t, ts);
          if (bounds && (ent.x + ent.w <= bounds.left + this.EPSILON || ent.x >= bounds.right - this.EPSILON)) continue;
          if (flags.overlapX && (ent.x + ent.w <= flags.leftX + this.EPSILON || ent.x >= flags.rightX - this.EPSILON)) continue;
          const ceiling = (flags.ceilingY !== undefined) ? flags.ceilingY : (bounds ? bounds.bottom : (t + 1) * ts);
          if (ent.y <= ceiling + this.EPSILON) {
            // R112: Snap with epsilon offset to exit the collision row and prevent redundant work
            ent.y = ceiling + this.EPSILON;
            const movingWithGravity = this.isMovingWithGravity(ent, 'y', ent.vy);
            ent.vy = 0;
            if (movingWithGravity) ent.grounded = true;
            break;
          }
        }
      }
      // The top world edge is queried as ty < 0 while moving upward, so
      // zero-velocity follow-up frames need an explicit contact check.
      if (ent.gravityVector?.y < -this.EPSILON && ent.y <= this.EPSILON * 4) {
        ent.grounded = true;
      }
    }
  }

  static resolveHorizontal(ent, ts, getTileFlagsFn) {
    if (ent.preventTurnaround) return;
    const t = Math.floor(ent.y / ts);
    const m = Math.floor((ent.y + ent.h * 0.5) / ts);
    const b = Math.floor((ent.y + ent.h - this.EPSILON) / ts);

    if (ent.vx > 0) {
      const r = Math.floor((ent.x + ent.w) / ts);
      for (const cy of [t, m, b]) {
        const flags = getTileFlagsFn(r, cy);
        if (!flags) continue;
        const gravityAlongX = ent.gravityVector &&
          Math.abs(ent.gravityVector.x) > Math.abs(ent.gravityVector.y);
        if ((flags.solid !== false || this.isSolidShape(flags)) &&
            !flags.climbable && (!flags.passThrough || gravityAlongX) &&
            !flags.shape?.startsWith('slope')) {
          const bounds = this.getHalfBoxBounds(flags.shape, r, cy, ts);
          if (bounds && (ent.y + ent.h <= bounds.top + this.EPSILON || ent.y >= bounds.bottom - this.EPSILON)) continue;
          if (flags.surfaceY !== undefined && flags.ceilingY !== undefined) {
            if (ent.y + ent.h <= flags.surfaceY + this.EPSILON || ent.y >= flags.ceilingY - this.EPSILON) continue;
          }
          ent.x = (flags.leftX !== undefined ? flags.leftX : (bounds ? bounds.left : r * ts)) - ent.w;
          const movingWithGravity = this.isMovingWithGravity(ent, 'x', ent.vx);
          if (ent.direction) { ent.direction = -1; ent.vx = -ent.vx; } else { ent.vx = 0; }
          if (movingWithGravity) ent.grounded = true;
          break;
        }
      }
    } else if (ent.vx < 0) {
      const l = Math.floor(ent.x / ts);
      for (const cy of [t, m, b]) {
        const flags = getTileFlagsFn(l, cy);
        if (!flags) continue;
        const gravityAlongX = ent.gravityVector &&
          Math.abs(ent.gravityVector.x) > Math.abs(ent.gravityVector.y);
        if ((flags.solid !== false || this.isSolidShape(flags)) &&
            !flags.climbable && (!flags.passThrough || gravityAlongX) &&
            !flags.shape?.startsWith('slope')) {
          const bounds = this.getHalfBoxBounds(flags.shape, l, cy, ts);
          if (bounds && (ent.y + ent.h <= bounds.top + this.EPSILON || ent.y >= bounds.bottom - this.EPSILON)) continue;
          if (flags.surfaceY !== undefined && flags.ceilingY !== undefined) {
            if (ent.y + ent.h <= flags.surfaceY + this.EPSILON || ent.y >= flags.ceilingY - this.EPSILON) continue;
          }
          ent.x = (flags.rightX !== undefined ? flags.rightX : (bounds ? bounds.right : (l + 1) * ts));
          const movingWithGravity = this.isMovingWithGravity(ent, 'x', ent.vx);
          if (ent.direction) { ent.direction = 1; ent.vx = -ent.vx; } else { ent.vx = 0; }
          if (movingWithGravity) ent.grounded = true;
          break;
        }
      }
      // Unlike the right edge, the left edge is queried at x === 0 rather
      // than x < 0, so preserve grounded state when gravity points left.
      if (ent.gravityVector?.x < -this.EPSILON && ent.x <= this.EPSILON * 4) {
        ent.grounded = true;
      }
    }
  }

  static rectsOverlap(a, b) {
    const hasRotA = a.rotation !== undefined && a.rotation !== 0;
    const hasRotB = b.rotation !== undefined && b.rotation !== 0;
    if (hasRotA || hasRotB) return this.obbOverlap(a, b);

    const aCircle = a.shape === 'circle';
    const bCircle = b.shape === 'circle';

    if (aCircle && bCircle) {
      const dx = (a.x + a.w/2) - (b.x + b.w/2);
      const dy = (a.y + a.h/2) - (b.y + b.h/2);
      const dist = Math.sqrt(dx*dx + dy*dy);
      return dist < (a.w/2 + b.w/2);
    }

    if (aCircle || bCircle) {
      const circle = aCircle ? a : b;
      const rect = aCircle ? b : a;
      const cx = circle.x + circle.w / 2;
      const cy = circle.y + circle.h / 2;
      const r = circle.w / 2;
      const closestX = Math.max(rect.x, Math.min(cx, rect.x + rect.w));
      const closestY = Math.max(rect.y, Math.min(cy, rect.y + rect.h));
      const dx = cx - closestX;
      const dy = cy - closestY;
      return (dx * dx + dy * dy) < (r * r);
    }
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  static obbOverlap(a, b) {
    const corners = object => {
      const cx = object.x + object.w / 2;
      const cy = object.y + object.h / 2;
      const hw = object.w / 2;
      const hh = object.h / 2;
      const angle = (object.rotation || 0) * Math.PI / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      return [
        [-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]
      ].map(([x, y]) => ({
        x: cx + x * cos - y * sin,
        y: cy + x * sin + y * cos
      }));
    };
    const axes = points => points.map((point, index) => {
      const next = points[(index + 1) % points.length];
      const ex = next.x - point.x;
      const ey = next.y - point.y;
      const length = Math.hypot(ex, ey) || 1;
      return { x: -ey / length, y: ex / length };
    });
    const project = (points, axis) => {
      const values = points.map(point => point.x * axis.x + point.y * axis.y);
      return { min: Math.min(...values), max: Math.max(...values) };
    };
    const aCorners = corners(a);
    const bCorners = corners(b);
    for (const axis of [...axes(aCorners), ...axes(bCorners)]) {
      const aProjection = project(aCorners, axis);
      const bProjection = project(bCorners, axis);
      if (aProjection.max - this.EPSILON < bProjection.min ||
          bProjection.max - this.EPSILON < aProjection.min) return false;
    }
    return true;
  }
}
