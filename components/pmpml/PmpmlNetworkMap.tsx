'use client';

import React, { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { PmpmlDepot, PmpmlStop } from '@/lib/pmpmlTypes';

if (typeof window !== 'undefined') {
  try {
    maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.js`);
  } catch {
    maplibregl.setWorkerUrl('/maplibre-gl-worker.js');
  }
}

interface PmpmlNetworkMapProps {
  depots: PmpmlDepot[];
  routeShape?: Array<[number, number]>;
  routeStops?: PmpmlStop[];
  nearbyStops?: Array<{ stop: PmpmlStop; distance_km: number }>;
  userLocation?: { lat: number; lon: number } | null;
  highlightPoints?: Array<{ lat: number; lon: number; label: string; kind: 'origin' | 'interchange' | 'dest' }>;
}

const OSM_STYLE: maplibregl.StyleSpecification = {
  version: 8,
  sources: {
    osm: {
      type: 'raster',
      tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'],
      tileSize: 256,
      attribution: '© OpenStreetMap contributors',
    },
  },
  layers: [
    {
      id: 'osm-tiles',
      type: 'raster',
      source: 'osm',
      minzoom: 0,
      maxzoom: 19,
    },
  ],
};

export default function PmpmlNetworkMap({
  depots,
  routeShape = [],
  routeStops = [],
  nearbyStops = [],
  userLocation = null,
  highlightPoints = [],
}: PmpmlNetworkMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: OSM_STYLE,
      center: [73.8567, 18.5204],
      zoom: 11.4,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', () => {
      map.addSource('pmpml-route-line', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'pmpml-route-casing',
        type: 'line',
        source: 'pmpml-route-line',
        paint: { 'line-color': '#064e3b', 'line-width': 7, 'line-opacity': 0.85 },
      });
      map.addLayer({
        id: 'pmpml-route-stroke',
        type: 'line',
        source: 'pmpml-route-line',
        paint: { 'line-color': '#10b981', 'line-width': 4, 'line-opacity': 0.95 },
      });
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []);

  // Update route polyline + markers whenever props change
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const clearMarkers = () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
    };

    const applyUpdates = () => {
      clearMarkers();

      // Update route polyline
      const lineCoords =
        routeShape.length >= 2
          ? routeShape
          : routeStops.map((s) => [s.stop_lon, s.stop_lat] as [number, number]);

      const src = map.getSource('pmpml-route-line') as maplibregl.GeoJSONSource | undefined;
      if (src) {
        src.setData({
          type: 'FeatureCollection',
          features:
            lineCoords.length >= 2
              ? [
                  {
                    type: 'Feature',
                    properties: {},
                    geometry: { type: 'LineString', coordinates: lineCoords },
                  },
                ]
              : [],
        });
      }

      const bounds = new maplibregl.LngLatBounds();
      let hasBounds = false;

      // Depots
      for (const d of depots) {
        const el = document.createElement('div');
        el.className =
          'flex h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-amber-600 text-[10px] font-bold text-white shadow-md';
        el.textContent = 'D';
        el.title = `${d.name}${d.metro_interchange ? ` • ${d.metro_interchange}` : ''}`;
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([d.lon, d.lat])
          .setPopup(
            new maplibregl.Popup({ offset: 14 }).setHTML(
              `<div class="text-xs font-sans"><strong>${d.name}</strong><br/><span style="color:#666">${d.type.toUpperCase()}</span>${
                d.metro_interchange ? `<br/><span style="color:#0284c7">Metro: ${d.metro_interchange}</span>` : ''
              }</div>`
            )
          )
          .addTo(map);
        markersRef.current.push(marker);
      }

      // Route stops (sample if very long, always keep endpoints)
      if (routeStops.length > 0) {
        routeStops.forEach((s, idx) => {
          const isEndpoint = idx === 0 || idx === routeStops.length - 1;
          const el = document.createElement('div');
          el.className = isEndpoint
            ? 'flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-emerald-600 text-[9px] font-bold text-white shadow'
            : 'h-2.5 w-2.5 rounded-full border border-white bg-emerald-400 shadow-sm';
          if (isEndpoint) el.textContent = idx === 0 ? 'A' : 'B';
          const marker = new maplibregl.Marker({ element: el })
            .setLngLat([s.stop_lon, s.stop_lat])
            .setPopup(
              new maplibregl.Popup({ offset: 10 }).setHTML(
                `<div class="text-xs"><strong>#${idx + 1} ${s.stop_name}</strong><br/><span style="color:#666">${s.stop_lat.toFixed(5)}, ${s.stop_lon.toFixed(5)}</span></div>`
              )
            )
            .addTo(map);
          markersRef.current.push(marker);
          bounds.extend([s.stop_lon, s.stop_lat]);
          hasBounds = true;
        });
      }

      // Nearby stops
      for (const item of nearbyStops) {
        const el = document.createElement('div');
        el.className =
          'h-3.5 w-3.5 rounded-full border-2 border-white bg-sky-600 shadow';
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([item.stop.stop_lon, item.stop.stop_lat])
          .setPopup(
            new maplibregl.Popup({ offset: 10 }).setHTML(
              `<div class="text-xs"><strong>${item.stop.stop_name}</strong><br/><span>${item.distance_km} km away • ${item.stop.routes.length} routes</span></div>`
            )
          )
          .addTo(map);
        markersRef.current.push(marker);
        bounds.extend([item.stop.stop_lon, item.stop.stop_lat]);
        hasBounds = true;
      }

      // Highlight points (Journey endpoints / interchange)
      for (const pt of highlightPoints) {
        const el = document.createElement('div');
        const bg =
          pt.kind === 'origin'
            ? 'bg-emerald-700'
            : pt.kind === 'interchange'
            ? 'bg-violet-600'
            : 'bg-rose-600';
        el.className = `rounded-full border-2 border-white px-2 py-0.5 text-[10px] font-bold text-white shadow-lg ${bg}`;
        el.textContent = pt.label;
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([pt.lon, pt.lat])
          .addTo(map);
        markersRef.current.push(marker);
        bounds.extend([pt.lon, pt.lat]);
        hasBounds = true;
      }

      // User location
      if (userLocation) {
        const el = document.createElement('div');
        el.className =
          'h-4 w-4 rounded-full border-2 border-white bg-blue-600 ring-4 ring-blue-400/40 shadow';
        const marker = new maplibregl.Marker({ element: el })
          .setLngLat([userLocation.lon, userLocation.lat])
          .addTo(map);
        markersRef.current.push(marker);
        bounds.extend([userLocation.lon, userLocation.lat]);
        hasBounds = true;
      }

      if (hasBounds) {
        map.fitBounds(bounds, { padding: 48, maxZoom: 14.5, duration: 700 });
      }
    };

    if (map.isStyleLoaded()) {
      applyUpdates();
    } else {
      map.once('load', applyUpdates);
    }
  }, [depots, routeShape, routeStops, nearbyStops, userLocation, highlightPoints]);

  return (
    <div className="pmpml-map-frame" style={{ height: 440, width: '100%' }}>
      <div ref={containerRef} style={{ height: '100%', width: '100%' }} />
      <div className="pmpml-map-legend">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#d97706', display: 'inline-block' }} /> Depots
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#059669', display: 'inline-block' }} /> Route Stops
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#0284c7', display: 'inline-block' }} /> Nearby Stops
        </span>
      </div>
    </div>
  );
}
