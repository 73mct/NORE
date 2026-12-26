import type { BoardNode, DrawPoint, DrawingElement, PortSide } from './types';

export function getPortPoint(node: BoardNode, side: PortSide): DrawPoint {
  switch (side) {
    case 'top':
      return { x: node.x + node.width / 2, y: node.y };
    case 'bottom':
      return { x: node.x + node.width / 2, y: node.y + node.height };
    case 'left':
      return { x: node.x, y: node.y + node.height / 2 };
    case 'right':
      return { x: node.x + node.width, y: node.y + node.height / 2 };
  }
}

export function getEdgeBezier(
  from: DrawPoint,
  fromSide: PortSide,
  to: DrawPoint,
  toSide: PortSide
): { path: string; mid: DrawPoint } {
  const dx = Math.abs(to.x - from.x);
  const dy = Math.abs(to.y - from.y);
  const offset = Math.max(46, Math.min(180, Math.hypot(dx, dy) * 0.42));

  const c1 = { ...from };
  const c2 = { ...to };

  if (fromSide === 'right') c1.x += offset;
  if (fromSide === 'left') c1.x -= offset;
  if (fromSide === 'bottom') c1.y += offset;
  if (fromSide === 'top') c1.y -= offset;

  if (toSide === 'right') c2.x += offset;
  if (toSide === 'left') c2.x -= offset;
  if (toSide === 'bottom') c2.y += offset;
  if (toSide === 'top') c2.y -= offset;

  const path = `M ${from.x} ${from.y} C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${to.x} ${to.y}`;

  // Cubic bezier midpoint at t = 0.5
  const t = 0.5;
  const mt = 1 - t;
  const mid = {
    x:
      mt * mt * mt * from.x +
      3 * mt * mt * t * c1.x +
      3 * mt * t * t * c2.x +
      t * t * t * to.x,
    y:
      mt * mt * mt * from.y +
      3 * mt * mt * t * c1.y +
      3 * mt * t * t * c2.y +
      t * t * t * to.y,
  };

  return { path, mid };
}

export function buildSmoothPath(points: DrawPoint[], smooth = true): string {
  if (points.length === 0) return '';
  if (points.length === 1) {
    const p = points[0];
    return `M ${p.x} ${p.y} L ${p.x + 0.1} ${p.y + 0.1}`;
  }
  if (!smooth || points.length === 2) {
    return points.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  }

  let d = `M ${points[0].x.toFixed(1)} ${points[0].y.toFixed(1)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const midX = (points[i].x + points[i + 1].x) / 2;
    const midY = (points[i].y + points[i + 1].y) / 2;
    d += ` Q ${points[i].x.toFixed(1)} ${points[i].y.toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x.toFixed(1)} ${last.y.toFixed(1)}`;
  return d;
}

export function getStrokeDasharray(style: DrawingElement['style'], width: number): string | undefined {
  if (style === 'dashed') return `${Math.max(6, width * 3.2)} ${Math.max(5, width * 2.2)}`;
  if (style === 'dotted') return `${Math.max(1.5, width * 0.6)} ${Math.max(5, width * 2.6)}`;
  return undefined;
}

export function getNearestPort(node: BoardNode, point: DrawPoint): PortSide {
  const sides: PortSide[] = ['top', 'right', 'bottom', 'left'];
  let best: PortSide = 'right';
  let bestDist = Infinity;
  for (const s of sides) {
    const p = getPortPoint(node, s);
    const d = Math.hypot(p.x - point.x, p.y - point.y);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}

export function uid(prefix = 'id'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}
