// @ts-check

/**
 * Unified Physics Core for PlatformerStudio.
 * Provides AABB collision resolution with sub-pixel precision and tunneling prevention.
 */

/**
 * Unified Physics Core for PlatformerStudio.
 * R21.1: Implements SAT (Separating Axis Theorem) and Epsilon padding for precision.
 */
export class PhysicsCore {
  static EPSILON = 0.0001;

  static isSolidShape(/** @type {any} */ flags) {
    return !!flags?.shape && flags.shape !== 'none';
  }

  static getHalfBoxBounds(/** @type {any} */ shape, /** @type {any} */ tileX, /** @type {any} */ tileY, /** @type {any} */ ts) {
    const left = tileX * ts;
    const top = tileY * ts;
    const half = ts * 0.5;
    if (shape === 'half_box_horizontal_top') return { left, top, right: left + ts, bottom: top + half };
    if (shape === 'half_box_horizontal_bottom') return { left, top: top + half, right: left + ts, bottom: top + ts };
    if (shape === 'half_box_vertical_left') return { left, top, right: left + half, bottom: top + ts };
    if (shape === 'half_box_vertical_right') return { left: left + half, top, right: left + ts, bottom: top + ts };
    return null;
  }

  /**
   * Resolves collisions for an entity against a map.
   */
  static update(/** @type {any} */ ent, /** @type {any} */ map, /** @type {any} */ dt, /** @type {any} */ tileSize, /** @type {any} */ getTileFlagsFn) {
    const ts = Math.max(1, tileSize);
    const speed = Math.sqrt(ent.vx * ent.vx + ent.vy * ent.vy);
    // R112: Cap steps to prevent infinite loops from zero-size tiles or extreme speeds
    const steps = Math.min(100, Math.ceil((speed * dt) / (ts * 0.5)) || 1);
    const sdt = dt / steps;

    for (let i = 0; i < steps; i++) {
      // Vertical
      ent.y += ent.vy * sdt;
      this.resolveVertical(ent, ts, getTileFlagsFn);
      // Horizontal
      ent.x += ent.vx * sdt;
      this.resolveHorizontal(ent, ts, getTileFlagsFn);
    }
  }

  static resolveVertical(/** @type {any} */ ent, /** @type {any} */ ts, /** @type {any} */ getTileFlagsFn) {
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
        // Default to solid unless explicitly marked false or climbable
        if (flags.solid === false && !this.isSolidShape(flags)) continue;
        if (flags.climbable) continue;

        const bounds = this.getHalfBoxBounds(flags.shape, cx, b, ts);
        if (bounds && (ent.x + ent.w <= bounds.left + this.EPSILON || ent.x >= bounds.right - this.EPSILON)) continue;
        
        let surface = b * ts;
        if (flags.surfaceY !== undefined) surface = flags.surfaceY;

        // R126: Pass-through (one-way) collision only triggers if entity is above the surface
        if (flags.passThrough && ent.y + ent.h > surface + 10) continue;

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

        if (ent.y + ent.h >= surface - this.EPSILON) {
          groundY = Math.min(groundY, surface);
          hit = true;
        }
      }
      if (hit) {
        ent.y = groundY - ent.h;
        ent.vy = 0;
        ent.grounded = true;
      } else {
        ent.grounded = false;
      }
    } else {
      const t = Math.floor(ent.y / ts);
      for (const cx of [l, r, m]) {
        const flags = getTileFlagsFn(cx, t);
        if (flags && (flags.solid !== false || this.isSolidShape(flags)) && !flags.passThrough) {
          const bounds = this.getHalfBoxBounds(flags.shape, cx, t, ts);
          if (bounds && (ent.x + ent.w <= bounds.left + this.EPSILON || ent.x >= bounds.right - this.EPSILON)) continue;
          const ceiling = (flags.ceilingY !== undefined) ? flags.ceilingY : (bounds ? bounds.bottom : (t + 1) * ts);
          if (ent.y <= ceiling + this.EPSILON) {
            // R112: Snap with epsilon offset to exit the collision row and prevent redundant work
            ent.y = ceiling + this.EPSILON;
            ent.vy = 0;
            break;
          }
        }
      }
    }
  }

  static resolveHorizontal(/** @type {any} */ ent, /** @type {any} */ ts, /** @type {any} */ getTileFlagsFn) {
    if (ent.preventTurnaround) return;
    const t = Math.floor(ent.y / ts);
    const m = Math.floor((ent.y + ent.h * 0.5) / ts);
    const b = Math.floor((ent.y + ent.h - this.EPSILON) / ts);

    if (ent.vx > 0) {
      const r = Math.floor((ent.x + ent.w) / ts);
      for (const cy of [t, m, b]) {
        const flags = getTileFlagsFn(r, cy);
        if (!flags) continue;
        if ((flags.solid !== false || this.isSolidShape(flags)) && !flags.climbable && !flags.passThrough && !flags.shape?.startsWith('slope')) {
          const bounds = this.getHalfBoxBounds(flags.shape, r, cy, ts);
          if (bounds && (ent.y + ent.h <= bounds.top + this.EPSILON || ent.y >= bounds.bottom - this.EPSILON)) continue;
          if (flags.surfaceY !== undefined && flags.ceilingY !== undefined) {
            if (ent.y + ent.h <= flags.surfaceY + this.EPSILON || ent.y >= flags.ceilingY - this.EPSILON) continue;
          }
          ent.x = (flags.leftX !== undefined ? flags.leftX : (bounds ? bounds.left : r * ts)) - ent.w;
          if (ent.direction) { ent.direction = -1; ent.vx = -ent.vx; } else { ent.vx = 0; }
          break;
        }
      }
    } else if (ent.vx < 0) {
      const l = Math.floor(ent.x / ts);
      for (const cy of [t, m, b]) {
        const flags = getTileFlagsFn(l, cy);
        if (!flags) continue;
        if ((flags.solid !== false || this.isSolidShape(flags)) && !flags.climbable && !flags.passThrough && !flags.shape?.startsWith('slope')) {
          const bounds = this.getHalfBoxBounds(flags.shape, l, cy, ts);
          if (bounds && (ent.y + ent.h <= bounds.top + this.EPSILON || ent.y >= bounds.bottom - this.EPSILON)) continue;
          if (flags.surfaceY !== undefined && flags.ceilingY !== undefined) {
            if (ent.y + ent.h <= flags.surfaceY + this.EPSILON || ent.y >= flags.ceilingY - this.EPSILON) continue;
          }
          ent.x = (flags.rightX !== undefined ? flags.rightX : (bounds ? bounds.right : (l + 1) * ts));
          if (ent.direction) { ent.direction = 1; ent.vx = -ent.vx; } else { ent.vx = 0; }
          break;
        }
      }
    }
  }

  /**
   * SAT-ready Collision Test (AABB, Circle, SAT-simplified)
   */
  static rectsOverlap(/** @type {any} */ a, /** @type {any} */ b) {
    // R84: OBB support - use SAT for rotated rects
    const hasRotA = a.rotation !== undefined && a.rotation !== 0;
    const hasRotB = b.rotation !== undefined && b.rotation !== 0;
    if (hasRotA || hasRotB) {
      return this.obbOverlap(a, b);
    }

    // R25.1: Circular hit-testing integration (Circle-Circle, Rect-Circle, Rect-Rect)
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

  /**
   * R84: Oriented Bounding Box (OBB) collision via Separating Axis Theorem (SAT).
   * Handles rotated rectangles. Falls back to AABB if neither has rotation.
   */
  static obbOverlap(/** @type {any} */ a, /** @type {any} */ b) {
    const getCorners = (/** @type {any} */ obj) => {
      const cx = obj.x + obj.w / 2;
      const cy = obj.y + obj.h / 2;
      const hw = obj.w / 2;
      const hh = obj.h / 2;
      const rot = (obj.rotation || 0) * Math.PI / 180;
      const cos = Math.cos(rot);
      const sin = Math.sin(rot);
      const localCorners = [
        { x: -hw, y: -hh }, { x: hw, y: -hh },
        { x: hw, y: hh }, { x: -hw, y: hh }
      ];
      return localCorners.map(c => ({
        x: cx + c.x * cos - c.y * sin,
        y: cy + c.x * sin + c.y * cos
      }));
    };

    const getAxes = (/** @type {any} */ corners) => {
      const axes = [];
      for (let i = 0; i < corners.length; i++) {
        const next = (i + 1) % corners.length;
        const edge = { x: corners[next].x - corners[i].x, y: corners[next].y - corners[i].y };
        const len = Math.sqrt(edge.x * edge.x + edge.y * edge.y);
        if (len > 0) {
          axes.push({ x: -edge.y / len, y: edge.x / len });
        }
      }
      return axes;
    };

    const project = (/** @type {any} */ corners, /** @type {any} */ axis) => {
      let min = Infinity, max = -Infinity;
      for (const c of corners) {
        const dot = c.x * axis.x + c.y * axis.y;
        if (dot < min) min = dot;
        if (dot > max) max = dot;
      }
      return { min, max };
    };

    const cornersA = getCorners(a);
    const cornersB = getCorners(b);
    const axes = [...getAxes(cornersA), ...getAxes(cornersB)];

    for (const axis of axes) {
      const projA = project(cornersA, axis);
      const projB = project(cornersB, axis);
      const EPSILON = 0.0001;
      if (projA.max - EPSILON < projB.min || projB.max - EPSILON < projA.min) {
        return false;
      }
    }
    return true;
  }
}
