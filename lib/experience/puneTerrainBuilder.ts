import * as THREE from 'three';

export interface DemMetadata {
  width: number;
  height: number;
  minLng: number;
  maxLng: number;
  minLat: number;
  maxLat: number;
  scale: number;
  minElevMeters: number;
  maxElevMeters: number;
  source: string;
}

export interface DemHeightfield {
  meta: DemMetadata;
  data: Uint16Array;
}

export const PUNE_CENTER_LNG = 74.245;
export const PUNE_CENTER_LAT = 18.645;
const METERS_PER_DEG_LAT = 110574;
const METERS_PER_DEG_LNG = 111320 * Math.cos((PUNE_CENTER_LAT * Math.PI) / 180);
export const WORLD_SCALE = 0.00065; // ~123 units E-W, ~107 units N-S
const BASE_DATUM_METERS = 420;
const BASE_SLAB_HEIGHT = 1.4;
const ELEV_EXAGGERATION = 0.013;

export function projectLngLatToWorldXZ(lng: number, lat: number): [number, number] {
  const x = (lng - PUNE_CENTER_LNG) * METERS_PER_DEG_LNG * WORLD_SCALE;
  const z = -(lat - PUNE_CENTER_LAT) * METERS_PER_DEG_LAT * WORLD_SCALE;
  return [x, z];
}

export function worldXZToLngLat(x: number, z: number): [number, number] {
  const lng = x / (METERS_PER_DEG_LNG * WORLD_SCALE) + PUNE_CENTER_LNG;
  const lat = -z / (METERS_PER_DEG_LAT * WORLD_SCALE) + PUNE_CENTER_LAT;
  return [lng, lat];
}

export function elevationToWorldY(elevMeters: number): number {
  return BASE_SLAB_HEIGHT + Math.max(0, elevMeters - BASE_DATUM_METERS) * ELEV_EXAGGERATION;
}

export function sampleDemElevationMeters(dem: DemHeightfield, lng: number, lat: number): number {
  const { width, height, minLng, maxLng, minLat, maxLat, scale } = dem.meta;
  const u = Math.max(0, Math.min(1, (lng - minLng) / (maxLng - minLng)));
  const v = Math.max(0, Math.min(1, (maxLat - lat) / (maxLat - minLat)));

  const fx = u * (width - 1);
  const fy = v * (height - 1);
  const x0 = Math.min(width - 2, Math.floor(fx));
  const y0 = Math.min(height - 2, Math.floor(fy));
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const wx = fx - x0;
  const wy = fy - y0;

  const e00 = dem.data[y0 * width + x0] / scale;
  const e10 = dem.data[y0 * width + x1] / scale;
  const e01 = dem.data[y1 * width + x0] / scale;
  const e11 = dem.data[y1 * width + x1] / scale;

  return (
    e00 * (1 - wx) * (1 - wy) +
    e10 * wx * (1 - wy) +
    e01 * (1 - wx) * wy +
    e11 * wx * wy
  );
}

export function sampleDemNormal(
  dem: DemHeightfield,
  lng: number,
  lat: number
): [number, number, number] {
  const dLng = 0.0025;
  const dLat = 0.0025;
  const eL = sampleDemElevationMeters(dem, lng - dLng, lat);
  const eR = sampleDemElevationMeters(dem, lng + dLng, lat);
  const eD = sampleDemElevationMeters(dem, lng, lat - dLat);
  const eU = sampleDemElevationMeters(dem, lng, lat + dLat);

  const dx = 2 * dLng * METERS_PER_DEG_LNG;
  const dz = 2 * dLat * METERS_PER_DEG_LAT;
  // Exaggerate slope slightly for visual biome classification
  const dyX = (eR - eL) * 2.2;
  const dyZ = (eU - eD) * 2.2;

  const nx = -dyX / dx;
  const nz = dyZ / dz;
  const ny = 1;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

// Major Pune reservoirs for realistic water coloring in DEM valleys
const MAJOR_WATER_BODIES: Array<{ lng: number; lat: number; rLng: number; rLat: number; maxElev: number }> = [
  { lng: 73.765, lat: 18.435, rLng: 0.045, rLat: 0.02, maxElev: 590 }, // Khadakwasla
  { lng: 73.51, lat: 18.51, rLng: 0.08, rLat: 0.045, maxElev: 625 }, // Mulshi
  { lng: 73.495, lat: 18.675, rLng: 0.045, rLat: 0.03, maxElev: 620 }, // Pavana
  { lng: 73.61, lat: 18.38, rLng: 0.045, rLat: 0.03, maxElev: 635 }, // Panshet / Varasgaon
  { lng: 73.81, lat: 18.18, rLng: 0.055, rLat: 0.025, maxElev: 635 }, // Bhatghar
  { lng: 75.02, lat: 18.13, rLng: 0.11, rLat: 0.075, maxElev: 505 }, // Ujani backwaters
];

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): [number, number, number] {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}

export function computeTerrainBiomeColor(
  lng: number,
  lat: number,
  elevMeters: number,
  normalY: number
): [number, number, number] {
  const slope = Math.max(0, 1 - normalY);

  // Reservoir / lake check
  for (const wb of MAJOR_WATER_BODIES) {
    const dx = (lng - wb.lng) / wb.rLng;
    const dy = (lat - wb.lat) / wb.rLat;
    if (dx * dx + dy * dy < 1.0 && elevMeters <= wb.maxElev && slope < 0.06) {
      return [0.11, 0.32, 0.44]; // Deep reservoir sapphire-teal
    }
  }

  // East-West Pune rainfall / biome gradient (0 = lush Western Ghats, 1 = dry eastern plains)
  const eastFactor = Math.max(0, Math.min(1, (lng - 73.55) / 1.15));

  // Base biome colors (linear-friendly sRGB values)
  const deepForest: [number, number, number] = [0.11, 0.28, 0.16];
  const lushValley: [number, number, number] = [0.22, 0.42, 0.21];
  const foothillGrass: [number, number, number] = [0.34, 0.48, 0.25];
  const agriPlain: [number, number, number] = [0.47, 0.42, 0.26];
  const dryGrassSoil: [number, number, number] = [0.55, 0.47, 0.30];
  const basaltRock: [number, number, number] = [0.36, 0.34, 0.31];
  const peakCrest: [number, number, number] = [0.52, 0.48, 0.42];
  const urbanBasin: [number, number, number] = [0.40, 0.39, 0.36];

  let color = lerpColor(lushValley, agriPlain, eastFactor);

  // Eastern dry plains & agricultural belt
  if (eastFactor > 0.55 && elevMeters < 620) {
    color = lerpColor(color, dryGrassSoil, (eastFactor - 0.55) * 1.4);
  }

  // Western Ghats / Sahyadri forest belt
  if (elevMeters > 620 && eastFactor < 0.55) {
    const forestWeight = Math.min(1, ((elevMeters - 620) / 280) * (1 - eastFactor * 1.3));
    color = lerpColor(color, deepForest, forestWeight * 0.85);
  }

  // Mid-elevation hilltops (Purandar, Sinhagad spurs, Junnar hills)
  if (elevMeters > 740 && elevMeters <= 1020) {
    color = lerpColor(color, foothillGrass, Math.min(0.45, (elevMeters - 740) / 500));
  }

  // Steep basalt cliffs & rocky escarpments
  if (slope > 0.08) {
    const rockWeight = Math.min(1, (slope - 0.08) / 0.18);
    color = lerpColor(color, basaltRock, rockWeight * 0.9);
  }

  // High Sahyadri summit ridges (> 1040m)
  if (elevMeters > 1040) {
    const peakWeight = Math.min(1, (elevMeters - 1040) / 320);
    color = lerpColor(color, peakCrest, peakWeight * 0.72);
  }

  // Subtle Pune City / PCMC urban basin shading
  const distPune = Math.hypot((lng - 73.856) * 1.1, lat - 18.53);
  if (distPune < 0.095 && elevMeters < 595 && slope < 0.05) {
    const uWeight = Math.max(0, 1 - distPune / 0.095) * 0.55;
    color = lerpColor(color, urbanBasin, uWeight);
  }

  // Subtle valley ambient occlusion darkening
  const ao = 0.86 + 0.14 * Math.min(1, Math.max(0, (elevMeters - 460) / 450));
  return [color[0] * ao, color[1] * ao, color[2] * ao];
}

// --- Point-in-polygon & Sutherland-Hodgman cell clipping ---

type Ring2D = Array<[number, number]>; // [lng, lat]

function pointInRing(lng: number, lat: number, ring: Ring2D): boolean {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const xi = ring[i][0];
    const yi = ring[i][1];
    const xj = ring[j][0];
    const yj = ring[j][1];
    const intersect =
      yi > lat !== yj > lat &&
      lng < ((xj - xi) * (lat - yi)) / (yj - yi + 1e-15) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function pointInPolygonWithHoles(lng: number, lat: number, rings: Ring2D[]): boolean {
  if (rings.length === 0 || !pointInRing(lng, lat, rings[0])) return false;
  for (let h = 1; h < rings.length; h++) {
    if (pointInRing(lng, lat, rings[h])) return false;
  }
  return true;
}

function clipRingToRect(
  ring: Ring2D,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): Ring2D {
  // Remove duplicate closing point if present
  let poly: Ring2D =
    ring.length > 1 &&
    Math.abs(ring[0][0] - ring[ring.length - 1][0]) < 1e-12 &&
    Math.abs(ring[0][1] - ring[ring.length - 1][1]) < 1e-12
      ? ring.slice(0, -1)
      : ring.slice();

  const clipEdge = (
    pts: Ring2D,
    isInside: (p: [number, number]) => boolean,
    intersect: (a: [number, number], b: [number, number]) => [number, number]
  ): Ring2D => {
    if (pts.length === 0) return [];
    const out: Ring2D = [];
    let prev = pts[pts.length - 1];
    let prevIn = isInside(prev);
    for (const curr of pts) {
      const currIn = isInside(curr);
      if (currIn) {
        if (!prevIn) out.push(intersect(prev, curr));
        out.push(curr);
      } else if (prevIn) {
        out.push(intersect(prev, curr));
      }
      prev = curr;
      prevIn = currIn;
    }
    return out;
  };

  poly = clipEdge(
    poly,
    (p) => p[0] >= minX,
    (a, b) => {
      const t = (minX - a[0]) / (b[0] - a[0] || 1e-15);
      return [minX, a[1] + t * (b[1] - a[1])];
    }
  );
  poly = clipEdge(
    poly,
    (p) => p[0] <= maxX,
    (a, b) => {
      const t = (maxX - a[0]) / (b[0] - a[0] || 1e-15);
      return [maxX, a[1] + t * (b[1] - a[1])];
    }
  );
  poly = clipEdge(
    poly,
    (p) => p[1] >= minY,
    (a, b) => {
      const t = (minY - a[1]) / (b[1] - a[1] || 1e-15);
      return [a[0] + t * (b[0] - a[0]), minY];
    }
  );
  poly = clipEdge(
    poly,
    (p) => p[1] <= maxY,
    (a, b) => {
      const t = (maxY - a[1]) / (b[1] - a[1] || 1e-15);
      return [a[0] + t * (b[0] - a[0]), maxY];
    }
  );

  return poly;
}

function ringBbox(ring: Ring2D): [number, number, number, number] {
  let minX = Infinity,
    maxX = -Infinity,
    minY = Infinity,
    maxY = -Infinity;
  for (const [x, y] of ring) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return [minX, maxX, minY, maxY];
}

export interface BuiltTalukaTerrain {
  id: string;
  name: string;
  surfaceGeometry: THREE.BufferGeometry;
  skirtGeometry: THREE.BufferGeometry;
  borderPositionsList: Float32Array[]; // Array of 3D polyline buffers for golden outline
  centerWorld: [number, number, number];
  boundsWorld: { minX: number; maxX: number; minZ: number; maxZ: number };
}

/**
 * Builds an exact, polygon-clipped 3D DEM terrain mesh + geological side walls +
 * surface-draped border polylines for a single Taluka GeoJSON feature.
 * Adjacent Talukas share identical coordinates & DEM heights along their shared borders.
 */
export function buildTalukaTerrainMesh(
  id: string,
  name: string,
  geometry: { type: 'Polygon' | 'MultiPolygon'; coordinates: unknown },
  dem: DemHeightfield,
  gridCols = 210,
  gridRows = 175
): BuiltTalukaTerrain {
  const polygons: Ring2D[][] =
    geometry.type === 'Polygon'
      ? [geometry.coordinates as Ring2D[]]
      : (geometry.coordinates as Ring2D[][]);

  const { minLng, maxLng, minLat, maxLat } = dem.meta;
  const dLng = (maxLng - minLng) / gridCols;
  const dLat = (maxLat - minLat) / gridRows;

  // Surface geometry buffers
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];

  // Deduplicate shared grid vertices via key when emitting regular cells
  const pushVertex = (lng: number, lat: number) => {
    const [wx, wz] = projectLngLatToWorldXZ(lng, lat);
    const elev = sampleDemElevationMeters(dem, lng, lat);
    const wy = elevationToWorldY(elev);
    const norm = sampleDemNormal(dem, lng, lat);
    const col = computeTerrainBiomeColor(lng, lat, elev, norm[1]);
    positions.push(wx, wy, wz);
    normals.push(norm[0], norm[1], norm[2]);
    colors.push(col[0], col[1], col[2]);
  };

  const emitTriangle = (
    a: [number, number],
    b: [number, number],
    c: [number, number]
  ) => {
    const [ax, az] = projectLngLatToWorldXZ(a[0], a[1]);
    const [bx, bz] = projectLngLatToWorldXZ(b[0], b[1]);
    const [cx, cz] = projectLngLatToWorldXZ(c[0], c[1]);
    // Ensure CCW in (x, -z) => upward +Y normal
    const cross = (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
    if (Math.abs(cross) < 1e-10) return;
    if (cross < 0) {
      pushVertex(a[0], a[1]);
      pushVertex(b[0], b[1]);
      pushVertex(c[0], c[1]);
    } else {
      pushVertex(a[0], a[1]);
      pushVertex(c[0], c[1]);
      pushVertex(b[0], b[1]);
    }
  };

  let minWX = Infinity,
    maxWX = -Infinity,
    minWZ = Infinity,
    maxWZ = -Infinity;

  for (const rings of polygons) {
    if (rings.length === 0) continue;
    const [pMinLng, pMaxLng, pMinLat, pMaxLat] = ringBbox(rings[0]);
    for (const [lng, lat] of rings[0]) {
      const [wx, wz] = projectLngLatToWorldXZ(lng, lat);
      if (wx < minWX) minWX = wx;
      if (wx > maxWX) maxWX = wx;
      if (wz < minWZ) minWZ = wz;
      if (wz > maxWZ) maxWZ = wz;
    }

    const cStart = Math.max(0, Math.floor((pMinLng - minLng) / dLng));
    const cEnd = Math.min(gridCols - 1, Math.floor((pMaxLng - minLng) / dLng));
    const rStart = Math.max(0, Math.floor((pMinLat - minLat) / dLat));
    const rEnd = Math.min(gridRows - 1, Math.floor((pMaxLat - minLat) / dLat));

    for (let r = rStart; r <= rEnd; r++) {
      const lat0 = minLat + r * dLat;
      const lat1 = lat0 + dLat;
      for (let c = cStart; c <= cEnd; c++) {
        const lng0 = minLng + c * dLng;
        const lng1 = lng0 + dLng;

        const in00 = pointInPolygonWithHoles(lng0, lat0, rings);
        const in10 = pointInPolygonWithHoles(lng1, lat0, rings);
        const in11 = pointInPolygonWithHoles(lng1, lat1, rings);
        const in01 = pointInPolygonWithHoles(lng0, lat1, rings);

        if (in00 && in10 && in11 && in01) {
          // Fast path: full grid cell inside polygon
          emitTriangle([lng0, lat0], [lng1, lat0], [lng1, lat1]);
          emitTriangle([lng0, lat0], [lng1, lat1], [lng0, lat1]);
          continue;
        }

        // Boundary or outside cell: clip outer ring & holes against cell rect
        const clippedOuter = clipRingToRect(rings[0], lng0, lng1, lat0, lat1);
        if (clippedOuter.length < 3) continue;

        const clippedHoles: Ring2D[] = [];
        for (let h = 1; h < rings.length; h++) {
          const ch = clipRingToRect(rings[h], lng0, lng1, lat0, lat1);
          if (ch.length >= 3) clippedHoles.push(ch);
        }

        const contourVecs = clippedOuter.map(([x, y]) => new THREE.Vector2(x, y));
        const holeVecs = clippedHoles.map((hole) =>
          hole.map(([x, y]) => new THREE.Vector2(x, y))
        );
        const allPts: Ring2D = [...clippedOuter];
        for (const hole of clippedHoles) allPts.push(...hole);

        try {
          const tris = THREE.ShapeUtils.triangulateShape(contourVecs, holeVecs);
          for (const [ia, ib, ic] of tris) {
            emitTriangle(allPts[ia], allPts[ib], allPts[ic]);
          }
        } catch {
          // Fallback if degenerate boundary sliver
          if (in00 || in10 || in11 || in01) {
            const centerLng = (lng0 + lng1) * 0.5;
            const centerLat = (lat0 + lat1) * 0.5;
            if (pointInPolygonWithHoles(centerLng, centerLat, rings)) {
              emitTriangle([lng0, lat0], [lng1, lat0], [lng1, lat1]);
              emitTriangle([lng0, lat0], [lng1, lat1], [lng0, lat1]);
            }
          }
        }
      }
    }
  }

  const surfaceGeometry = new THREE.BufferGeometry();
  surfaceGeometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  surfaceGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  surfaceGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  surfaceGeometry.computeBoundingSphere();

  // --- Geological Side Walls (Skirt) + Surface-draped Border Polylines ---
  const skirtPos: number[] = [];
  const skirtNorm: number[] = [];
  const skirtCol: number[] = [];
  const borderPositionsList: Float32Array[] = [];

  for (const rings of polygons) {
    for (let rIdx = 0; rIdx < rings.length; rIdx++) {
      const ring = rings[rIdx];
      if (ring.length < 2) continue;

      // Subdivide long border segments so border follows DEM terrain ridges smoothly
      const denseRing: Ring2D = [];
      const maxSegDeg = 0.0045;
      for (let i = 0; i < ring.length - 1; i++) {
        const [x0, y0] = ring[i];
        const [x1, y1] = ring[i + 1];
        const dist = Math.hypot(x1 - x0, y1 - y0);
        const steps = Math.max(1, Math.ceil(dist / maxSegDeg));
        for (let s = 0; s < steps; s++) {
          const t = s / steps;
          denseRing.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
        }
      }
      denseRing.push(ring[ring.length - 1]);

      const borderLine = new Float32Array(denseRing.length * 3);

      for (let i = 0; i < denseRing.length; i++) {
        const [lng, lat] = denseRing[i];
        const [wx, wz] = projectLngLatToWorldXZ(lng, lat);
        const elev = sampleDemElevationMeters(dem, lng, lat);
        const wy = elevationToWorldY(elev);

        borderLine[i * 3] = wx;
        borderLine[i * 3 + 1] = wy + 0.055;
        borderLine[i * 3 + 2] = wz;

        if (i < denseRing.length - 1) {
          const [lngN, latN] = denseRing[i + 1];
          const [wxN, wzN] = projectLngLatToWorldXZ(lngN, latN);
          const elevN = sampleDemElevationMeters(dem, lngN, latN);
          const wyN = elevationToWorldY(elevN);

          // Outward horizontal normal for skirt wall
          const dx = wxN - wx;
          const dz = wzN - wz;
          const len = Math.hypot(dx, dz) || 1;
          // For outer ring, outward normal; double-sided material handles holes cleanly too
          const nx = dz / len;
          const nz = -dx / len;

          const topC: [number, number, number] = [0.27, 0.24, 0.21]; // Basalt layer
          const botC: [number, number, number] = [0.11, 0.095, 0.085]; // Dark bedrock base

          // Quad (wx, wy, wz) -> (wxN, wyN, wzN) -> (wxN, 0, wzN) -> (wx, 0, wz)
          skirtPos.push(wx, wy, wz, wx, 0, wz, wxN, 0, wzN);
          skirtNorm.push(nx, 0, nz, nx, 0, nz, nx, 0, nz);
          skirtCol.push(...topC, ...botC, ...botC);

          skirtPos.push(wx, wy, wz, wxN, 0, wzN, wxN, wyN, wzN);
          skirtNorm.push(nx, 0, nz, nx, 0, nz, nx, 0, nz);
          skirtCol.push(...topC, ...botC, ...topC);
        }
      }

      if (rIdx === 0) {
        borderPositionsList.push(borderLine);
      }
    }
  }

  const skirtGeometry = new THREE.BufferGeometry();
  skirtGeometry.setAttribute('position', new THREE.Float32BufferAttribute(skirtPos, 3));
  skirtGeometry.setAttribute('normal', new THREE.Float32BufferAttribute(skirtNorm, 3));
  skirtGeometry.setAttribute('color', new THREE.Float32BufferAttribute(skirtCol, 3));
  skirtGeometry.computeBoundingSphere();

  const centerWX = (minWX + maxWX) * 0.5;
  const centerWZ = (minWZ + maxWZ) * 0.5;
  const [cLng, cLat] = worldXZToLngLat(centerWX, centerWZ);
  const centerWY = elevationToWorldY(sampleDemElevationMeters(dem, cLng, cLat));

  return {
    id,
    name,
    surfaceGeometry,
    skirtGeometry,
    borderPositionsList,
    centerWorld: [centerWX, centerWY, centerWZ],
    boundsWorld: { minX: minWX, maxX: maxWX, minZ: minWZ, maxZ: maxWZ },
  };
}
