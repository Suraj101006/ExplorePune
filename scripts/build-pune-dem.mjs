/**
 * Fetches real-world elevation tiles (AWS Terrain Tiles / Terrarium, derived from
 * SRTM 30m & Copernicus DEM) for Pune District and resamples them into a compact
 * 16-bit binary heightfield (0.1m vertical resolution) + metadata JSON.
 *
 * Run: node scripts/build-pune-dem.mjs
 */

import fs from 'fs';
import path from 'path';
import sharp from 'sharp';

const ZOOM = 11;
const MIN_LNG = 73.30;
const MAX_LNG = 75.18;
const MIN_LAT = 17.88;
const MAX_LAT = 19.42;

// 640 x 540 grid (~300m horizontal resolution across Pune District)
const GRID_W = 640;
const GRID_H = 540;
const ELEV_SCALE = 10; // store tenths of a meter in Uint16 (0.1m precision)

function lngToTileX(lng, z) {
  return ((lng + 180) / 360) * Math.pow(2, z);
}

function latToTileY(lat, z) {
  const rad = (lat * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * Math.pow(2, z);
}

async function fetchTile(z, x, y) {
  const url = `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${z}/${x}/${y}.png`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to fetch tile ${z}/${x}/${y}: ${res.status}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, channels: info.channels };
}

async function main() {
  const xMin = Math.floor(lngToTileX(MIN_LNG, ZOOM));
  const xMax = Math.floor(lngToTileX(MAX_LNG, ZOOM));
  const yMin = Math.floor(latToTileY(MAX_LAT, ZOOM));
  const yMax = Math.floor(latToTileY(MIN_LAT, ZOOM));

  const totalTiles = (xMax - xMin + 1) * (yMax - yMin + 1);
  console.log(`Fetching ${totalTiles} Terrarium DEM tiles at z=${ZOOM} (x:${xMin}..${xMax}, y:${yMin}..${yMax})...`);

  const tileMap = new Map();
  const tasks = [];
  for (let ty = yMin; ty <= yMax; ty++) {
    for (let tx = xMin; tx <= xMax; tx++) {
      tasks.push({ tx, ty });
    }
  }

  // Fetch in batches of 12
  const BATCH = 12;
  for (let i = 0; i < tasks.length; i += BATCH) {
    const batch = tasks.slice(i, i + BATCH);
    await Promise.all(
      batch.map(async ({ tx, ty }) => {
        const tile = await fetchTile(ZOOM, tx, ty);
        tileMap.set(`${tx},${ty}`, tile);
      })
    );
    process.stdout.write(`\rFetched ${Math.min(i + BATCH, tasks.length)}/${tasks.length} tiles`);
  }
  console.log('\nResampling to uniform geographic grid...');

  function sampleTileElevation(tx, ty, px, py) {
    const tile = tileMap.get(`${tx},${ty}`);
    if (!tile) return 550;
    const cx = Math.max(0, Math.min(tile.width - 1, px));
    const cy = Math.max(0, Math.min(tile.height - 1, py));
    const idx = (cy * tile.width + cx) * tile.channels;
    const r = tile.data[idx];
    const g = tile.data[idx + 1];
    const b = tile.data[idx + 2];
    return r * 256 + g + b / 256 - 32768;
  }

  function sampleBilinearElevation(lng, lat) {
    const fxTile = lngToTileX(lng, ZOOM);
    const fyTile = latToTileY(lat, ZOOM);
    const gx = fxTile * 256;
    const gy = fyTile * 256;

    const x0 = Math.floor(gx);
    const y0 = Math.floor(gy);
    const x1 = x0 + 1;
    const y1 = y0 + 1;
    const wx = gx - x0;
    const wy = gy - y0;

    const getAtGlobalPx = (px, py) => {
      const tx = Math.floor(px / 256);
      const ty = Math.floor(py / 256);
      return sampleTileElevation(tx, ty, px - tx * 256, py - ty * 256);
    };

    const e00 = getAtGlobalPx(x0, y0);
    const e10 = getAtGlobalPx(x1, y0);
    const e01 = getAtGlobalPx(x0, y1);
    const e11 = getAtGlobalPx(x1, y1);

    return (
      e00 * (1 - wx) * (1 - wy) +
      e10 * wx * (1 - wy) +
      e01 * (1 - wx) * wy +
      e11 * wx * wy
    );
  }

  const out = new Uint16Array(GRID_W * GRID_H);
  let minElev = Infinity;
  let maxElev = -Infinity;

  for (let row = 0; row < GRID_H; row++) {
    // row 0 = north (MAX_LAT), row GRID_H-1 = south (MIN_LAT)
    const lat = MAX_LAT - (row / (GRID_H - 1)) * (MAX_LAT - MIN_LAT);
    for (let col = 0; col < GRID_W; col++) {
      const lng = MIN_LNG + (col / (GRID_W - 1)) * (MAX_LNG - MIN_LNG);
      const elev = Math.max(0, sampleBilinearElevation(lng, lat));
      if (elev < minElev) minElev = elev;
      if (elev > maxElev) maxElev = elev;
      out[row * GRID_W + col] = Math.min(65535, Math.round(elev * ELEV_SCALE));
    }
  }

  const outDir = path.join(process.cwd(), 'public', 'dem');
  fs.mkdirSync(outDir, { recursive: true });

  const binPath = path.join(outDir, 'pune_dem_v1.bin');
  fs.writeFileSync(binPath, Buffer.from(out.buffer));

  const metaPath = path.join(outDir, 'pune_dem_meta.json');
  const meta = {
    width: GRID_W,
    height: GRID_H,
    minLng: MIN_LNG,
    maxLng: MAX_LNG,
    minLat: MIN_LAT,
    maxLat: MAX_LAT,
    scale: ELEV_SCALE,
    minElevMeters: Number(minElev.toFixed(1)),
    maxElevMeters: Number(maxElev.toFixed(1)),
    source: 'AWS Terrain Tiles (Terrarium z=11 / SRTM & Copernicus DEM)',
    generatedAt: new Date().toISOString(),
  };
  fs.writeFileSync(metaPath, JSON.stringify(meta, null, 2));

  console.log(`Wrote ${binPath} (${(out.byteLength / 1024).toFixed(1)} KB)`);
  console.log(`Elevation range across Pune bbox: ${meta.minElevMeters}m .. ${meta.maxElevMeters}m`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
