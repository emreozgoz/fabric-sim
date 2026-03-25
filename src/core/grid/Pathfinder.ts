export interface Point {
    x: number;
    y: number;
}

/**
 * Finds a simple orthogonal path (L-shape) from the center of the start machine
 * to the center of the end machine.
 */
export function findOrthogonalPath(
    startX: number,
    startY: number,
    startW: number,
    startH: number,
    endX: number,
    endY: number,
    endW: number,
    endH: number,
): Point[] {
    // Use the center coordinates of the machines for the path nodes
    const cx1 = startX + startW / 2;
    const cy1 = startY + startH / 2;
    const cx2 = endX + endW / 2;
    const cy2 = endY + endH / 2;

    // Simple L-shape: horizontal first, then vertical
    const path: Point[] = [];
    path.push({ x: cx1, y: cy1 });

    // If there's a horizontal difference, add the corner point
    if (cx1 !== cx2 && cy1 !== cy2) {
        path.push({ x: cx2, y: cy1 });
    }

    path.push({ x: cx2, y: cy2 });

    return path;
}

/**
 * Calculates the total length of a path built from points.
 */
export function calculatePathLength(path: Point[]): number {
    let length = 0;
    for (let i = 0; i < path.length - 1; i++) {
        length += Math.abs(path[i + 1].x - path[i].x) + Math.abs(path[i + 1].y - path[i].y);
    }
    return length;
}

/**
 * Calculates a point along a multi-segment path based on progress (0 to 1).
 */
export function getPointAlongPath(path: Point[], progress: number): Point {
    if (path.length === 0) return { x: 0, y: 0 };
    if (path.length === 1) return { x: path[0].x, y: path[0].y };
    if (progress <= 0) return { x: path[0].x, y: path[0].y };
    if (progress >= 1) return { x: path[path.length - 1].x, y: path[path.length - 1].y };

    const totalLength = calculatePathLength(path);
    let targetDist = progress * totalLength;

    for (let i = 0; i < path.length - 1; i++) {
        const p1 = path[i];
        const p2 = path[i + 1];
        const segLen = Math.abs(p2.x - p1.x) + Math.abs(p2.y - p1.y);

        if (targetDist <= segLen) {
            // Lerp on this segment
            const t = segLen === 0 ? 0 : targetDist / segLen;
            return {
                x: p1.x + (p2.x - p1.x) * t,
                y: p1.y + (p2.y - p1.y) * t,
            };
        }
        targetDist -= segLen;
    }

    // Fallback to end
    return { x: path[path.length - 1].x, y: path[path.length - 1].y };
}
