const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
export function buildNavigation(level, clearings, trailRadius, world) {
  const obstacles = level.obstacles ?? [];
  const vertices = [...new Set(level.routes.flat())];
  const segments = level.routes.flatMap(route => route.slice(1).map((b, i) => {
    const a = route[i];
    const dx = b.x - a.x, dy = b.y - a.y;
    return { a, b, dx, dy, squared: dx * dx + dy * dy };
  }));

  function nearestSegment(x, y) {
    let minimum = Infinity;
    let result;
    for (const segment of segments) {
      const { a, dx, dy, squared } = segment;
      const fraction = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / squared));
      const px = a.x + fraction * dx, py = a.y + fraction * dy;
      const d2 = (px - x) ** 2 + (py - y) ** 2;
      if (d2 < minimum) {
        minimum = d2;
        result = { x: px, y: py, segment };
      }
    }
    return { ...result, distance: Math.sqrt(minimum) };
  }

  function insideTrail(x, y) {
    if (x < 0 || y < 0 || x > world.width || y > world.height) return false;
    if (clearings.some(c => (x - c.x) ** 2 + (y - c.y) ** 2 <= c.radius ** 2)) return true;
    return nearestSegment(x, y).distance <= trailRadius + 0.00001;
  }

  function isWalkable(x, y) {
    return insideTrail(x, y) && !obstacles.some(o => Math.hypot(x-o.x,y-o.y) < o.radius-.00001);
  }

  // When a move reaches the forest edge, keep its component along the edge.
  function move(actor, x, y) {
    const trail = nearestSegment(x, y);
    let centre = trail, radius = trailRadius, gap = trail.distance - radius;
    for (const clearing of clearings) {
      const clearingGap = Math.hypot(x - clearing.x, y - clearing.y) - clearing.radius;
      if (clearingGap < gap) {
        centre = clearing;
        radius = clearing.radius;
        gap = clearingGap;
      }
    }
    if (gap > 0) {
      const scale = radius / (gap + radius);
      x = centre.x + (x - centre.x) * scale;
      y = centre.y + (y - centre.y) * scale;
    }
    for (const obstacle of obstacles) {
      const dx = x - obstacle.x, dy = y - obstacle.y;
      if (Math.hypot(dx,dy) >= obstacle.radius) continue;
      const angle = dx || dy ? Math.atan2(dy,dx) : Math.atan2(actor.y-obstacle.y,actor.x-obstacle.x);
      x = obstacle.x + Math.cos(angle) * obstacle.radius;
      y = obstacle.y + Math.sin(angle) * obstacle.radius;
    }
    actor.x = x;
    actor.y = y;
  }

  // Local guidance and cubs use the same paths, including the east fork which
  // belongs to three routes. Precompute next hops once for this small fixed map.
  const costs = vertices.map(a => vertices.map(b => a === b ? 0 : Infinity));
  const next = vertices.map(() => vertices.map(() => -1));
  for (const { a, b } of segments) {
    const i = vertices.indexOf(a), j = vertices.indexOf(b);
    costs[i][j] = costs[j][i] = distance(a, b);
    next[i][j] = j;
    next[j][i] = i;
  }
  for (let k = 0; k < vertices.length; k++) {
    for (let i = 0; i < vertices.length; i++) {
      for (let j = 0; j < vertices.length; j++) {
        if (costs[i][k] + costs[k][j] < costs[i][j]) {
          costs[i][j] = costs[i][k] + costs[k][j];
          next[i][j] = next[i][k];
        }
      }
    }
  }

  function clearLine(from, to) {
    const steps = Math.ceil(distance(from, to) / 14);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (!insideTrail(from.x + t * (to.x - from.x), from.y + t * (to.y - from.y))) return false;
    }
    return true;
  }

  function routeTurn(from, to) {
    if (distance(from, to) <= 175 && clearLine(from, to)) return to;
    const start = nearestSegment(from.x, from.y), end = nearestSegment(to.x, to.y);
    let best = Infinity, first = 0, last = 0;
    for (const a of [start.segment.a, start.segment.b]) {
      for (const b of [end.segment.a, end.segment.b]) {
        const i = vertices.indexOf(a), j = vertices.indexOf(b);
        const cost = distance(start, a) + costs[i][j] + distance(b, end);
        if (cost < best) { best = cost; first = i; last = j; }
      }
    }
    const path = [start, vertices[first]];
    for (let i = first; i !== last;) {
      i = next[i][last];
      path.push(vertices[i]);
    }
    path.push(end, to);
    let guide = start;
    for (const point of path) {
      if (!clearLine(from, point)) break;
      guide = point;
      if (distance(from, guide) >= 105) break;
    }
    return guide;
  }

  function nextTurn(from, to) {
    const target = routeTurn(from,to);
    if (!obstacles.length) return target;
    const dx = target.x-from.x, dy = target.y-from.y;
    const lengthSquared = dx*dx+dy*dy;
    if (!lengthSquared) return target;
    for (const obstacle of obstacles) {
      const t = Math.max(0,Math.min(1,((obstacle.x-from.x)*dx+(obstacle.y-from.y)*dy)/lengthSquared));
      if (Math.hypot(from.x+dx*t-obstacle.x,from.y+dy*t-obstacle.y) >= obstacle.radius-.00001) continue;
      // A short arc around the trunk keeps a following cub moving even when
      // Maya walks straight across the far side of it.
      const enter = Math.atan2(from.y-obstacle.y,from.x-obstacle.x);
      const exit = Math.atan2(target.y-obstacle.y,target.x-obstacle.x);
      const turn = Math.atan2(Math.sin(exit-enter),Math.cos(exit-enter));
      const angle = enter + Math.sign(turn || 1) * Math.min(.65,Math.abs(turn));
      const clearance = obstacle.radius+5;
      return {x:obstacle.x+clearance*Math.cos(angle), y:obstacle.y+clearance*Math.sin(angle)};
    }
    return target;
  }

  return { isWalkable, move, nextTurn, nearestSegment };
}
