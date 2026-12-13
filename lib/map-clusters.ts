type Point = { lat: number; lng: number };
type Pixel = { x: number; y: number };
export type MapCluster<T> = Point & { items: T[] };
type ClusterViewport<T> = {
  width: number;
  height: number;
  shouldCull: (item: T) => boolean;
  margin?: number;
};

// Use the same spatial index for individual points and the much smaller set
// of screen-space groups. Only the first pass needs to cull off-screen items.
function groupPoints<T extends Point>(items: T[], project: (point: Point) => Pixel, radius: number, viewport?: ClusterViewport<T>) {
  const groups: { anchor: Pixel; items: T[] }[] = [];
  const cells = new Map<string, number[]>();
  // Keep one cluster radius beyond the canvas so locations near its edge can still group.
  const margin = viewport?.margin ?? radius;
  for (const item of items) {
    const pixel = project(item);
    if (viewport?.shouldCull(item) && !(
      pixel.x >= -margin && pixel.x <= viewport.width + margin
      && pixel.y >= -margin && pixel.y <= viewport.height + margin
    )) continue;
    const x = Math.floor(pixel.x / radius), y = Math.floor(pixel.y / radius);
    let groupIndex: number | undefined;
    for (let dx = -1; dx <= 1 && groupIndex === undefined; dx++) {
      for (let dy = -1; dy <= 1 && groupIndex === undefined; dy++) {
        groupIndex = cells.get(`${x + dx}:${y + dy}`)?.find(index =>
          Math.abs(groups[index].anchor.x - pixel.x) < radius && Math.abs(groups[index].anchor.y - pixel.y) < radius);
      }
    }
    if (groupIndex === undefined) {
      groupIndex = groups.length;
      groups.push({ anchor: pixel, items: [] });
      const key = `${x}:${y}`;
      const bucket = cells.get(key) ?? [];
      bucket.push(groupIndex);
      cells.set(key, bucket);
    }
    groups[groupIndex].items.push(item);
  }
  return groups.map(group => group.items);
}

function centered<T extends Point>(items: T[]): MapCluster<T> {
  return { items,
    lat: items.reduce((sum, point) => sum + point.lat, 0) / items.length,
    lng: items.reduce((sum, point) => sum + point.lng, 0) / items.length,
  };
}

// Moving a pin from its first member to its centroid can place it on top
// of another pin. Merge overlapping square footprints until stable. Each
// merge reduces the count and retains the weight of every original point.
export function clusterMapEvents<T extends Point>(items: T[], project: (point: Point) => Pixel, radius = 48, viewport?: ClusterViewport<T>): MapCluster<T>[] {
  let clusters = groupPoints(items, project, radius, viewport).map(centered<T>);
  while (clusters.length > 1) {
    const groups = groupPoints(clusters, project, radius);
    if (groups.length === clusters.length) break;
    clusters = groups.map(group => group.length === 1 ? group[0] : centered(group.flatMap(cluster => cluster.items)));
  }
  return clusters;
}
