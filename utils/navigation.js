// @ts-check

/**
 * utils/navigation.js
 * A* Pathfinding with O(log n) MinHeap priority queue (R46).
 */

class MinHeap {
  constructor() {
    this.data = /** @type {any[]} */ ([]);
  }

  push(/** @type {any} */ item, /** @type {any} */ priority) {
    this.data.push({ item, priority });
    this._bubbleUp(this.data.length - 1);
  }

  pop() {
    if (this.data.length === 0) return null;
    if (this.data.length === 1) return this.data.pop().item;
    const top = this.data[0].item;
    this.data[0] = this.data.pop();
    this._sinkDown(0);
    return top;
  }

  get size() { return this.data.length; }

  _bubbleUp(/** @type {any} */ i) {
    while (i > 0) {
      const parent = (i - 1) >> 1;
      if (this.data[i].priority < this.data[parent].priority) {
        [this.data[i], this.data[parent]] = [this.data[parent], this.data[i]];
        i = parent;
      } else break;
    }
  }

  _sinkDown(/** @type {any} */ i) {
    const n = this.data.length;
    while (true) {
      let smallest = i;
      const left = 2 * i + 1;
      const right = 2 * i + 2;
      if (left < n && this.data[left].priority < this.data[smallest].priority) smallest = left;
      if (right < n && this.data[right].priority < this.data[smallest].priority) smallest = right;
      if (smallest !== i) {
        [this.data[i], this.data[smallest]] = [this.data[smallest], this.data[i]];
        i = smallest;
      } else break;
    }
  }
}

export class Navigation {
  static getPath(/** @type {any} */ start, /** @type {any} */ end, /** @type {any} */ width, /** @type {any} */ height, /** @type {any} */ isSolidFn, options = /** @type {any} */ ({})) {
    const { maxJumpHeight = 0, maxJumpDistance = 0, isGrounded = false } = options;
    const startKey = `${start.x},${start.y}`;
    const endKey = `${end.x},${end.y}`;
    
    if (isSolidFn(end.x, end.y)) return null;

    const openSet = new MinHeap();
    const inOpen = new Set([startKey]);
    const closedSet = new Set();
    const cameFrom = new Map();
    const gScore = new Map([[startKey, 0]]);

    openSet.push(startKey, this._heuristic(start, end));

    const getPos = (/** @type {any} */ key) => {
      const [x, y] = key.split(',').map(Number);
      return { x, y };
    };

    while (openSet.size > 0) {
      const currentKey = openSet.pop();
      
      if (currentKey === endKey) {
        return this._reconstructPath(cameFrom, currentKey);
      }

      closedSet.add(currentKey);
      const current = getPos(currentKey);

      // Basic 4-directional moves (always available)
      const neighbors = [
        { x: current.x + 1, y: current.y },
        { x: current.x - 1, y: current.y },
        { x: current.x, y: current.y + 1 },
        { x: current.x, y: current.y - 1 }
      ];

      // R93: Diagonal jump arcs for grounded enemies
      if (isGrounded && maxJumpHeight > 0 && maxJumpDistance > 0) {
        // Jump arcs: move up to maxJumpHeight and across up to maxJumpDistance
        // The pathfinder "jumps" over obstacles by moving diagonally in arcs
        for (let dy = -maxJumpHeight; dy <= 0; dy++) {
          for (let dx = -maxJumpDistance; dx <= maxJumpDistance; dx++) {
            if (dx === 0 && dy === 0) continue;
            // Skip basic cardinal moves (already covered above)
            if (dy === 0 && Math.abs(dx) === 1) continue;
            if (dx === 0 && dy === -1) continue;
            
            const nx = current.x + dx;
            const ny = current.y + dy;
            
            // Bounds check
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            // Destination must not be solid
            if (isSolidFn(nx, ny)) continue;
            // The tile directly below the destination must be solid (landing)
            if (ny + 1 < height && !isSolidFn(nx, ny + 1)) continue;
            // The arc path must be clear: no solid tiles in the column above the jump
            // Check that the landing column is clear from the start height to landing height
            let blocked = false;
            if (dx !== 0) {
              // For horizontal jumps, check that there's a clear vertical column
              // at the landing x, from current.y up to landing y
              const minY = Math.min(current.y, ny);
              const maxY2 = Math.max(current.y, ny);
              for (let checkY = minY; checkY <= maxY2; checkY++) {
                if (isSolidFn(nx, checkY)) {
                  blocked = true;
                  break;
                }
              }
              // Also check the origin column is clear from landing height
              if (!blocked) {
                for (let checkY = minY; checkY <= maxY2; checkY++) {
                  if (isSolidFn(current.x, checkY)) {
                    blocked = true;
                    break;
                  }
                }
              }
            }
            if (blocked) continue;

            const neighborKey = `${nx},${ny}`;
            if (closedSet.has(neighborKey)) continue;

            // Jump cost: use Euclidean distance so longer jumps cost more
            const jumpCost = Math.sqrt(dx * dx + dy * dy);
            const tentativeG = (gScore.get(currentKey) ?? Infinity) + jumpCost;

            if (tentativeG < (gScore.get(neighborKey) ?? Infinity)) {
              cameFrom.set(neighborKey, currentKey);
              gScore.set(neighborKey, tentativeG);
              const fScore = tentativeG + this._heuristic({ x: nx, y: ny }, end);

              if (!inOpen.has(neighborKey)) {
                inOpen.add(neighborKey);
                openSet.push(neighborKey, fScore);
              } else {
                openSet.push(neighborKey, fScore);
              }
            }
          }
        }
      }

      for (const neighbor of neighbors) {
        if (neighbor.x < 0 || neighbor.x >= width || neighbor.y < 0 || neighbor.y >= height) continue;
        if (isSolidFn(neighbor.x, neighbor.y)) continue;

        const neighborKey = `${neighbor.x},${neighbor.y}`;
        if (closedSet.has(neighborKey)) continue;

        const tentativeG = (gScore.get(currentKey) ?? Infinity) + 1;

        if (tentativeG < (gScore.get(neighborKey) ?? Infinity)) {
          cameFrom.set(neighborKey, currentKey);
          gScore.set(neighborKey, tentativeG);
          const fScore = tentativeG + this._heuristic(neighbor, end);
          
          if (!inOpen.has(neighborKey)) {
            inOpen.add(neighborKey);
            openSet.push(neighborKey, fScore);
          } else {
            // Update priority by re-inserting (lazy deletion)
            openSet.push(neighborKey, fScore);
          }
        }
      }
    }

    return null;
  }

  static _heuristic(/** @type {any} */ a, /** @type {any} */ b) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
  }

  static _reconstructPath(/** @type {any} */ cameFrom, /** @type {any} */ currentKey) {
    const path = [];
    while (currentKey) {
      const [x, y] = currentKey.split(',').map(Number);
      path.unshift({ x, y });
      currentKey = cameFrom.get(currentKey);
    }
    return path;
  }
}
