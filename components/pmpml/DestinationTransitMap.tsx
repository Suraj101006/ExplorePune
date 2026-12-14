'use client';

import React, { useEffect, useRef } from 'react';
import * as maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import type { MultimodalJourneyOption } from '@/lib/pmpmlNetwork';

if (typeof window !== 'undefined') {
  try {
    maplibregl.setWorkerUrl(`${window.location.origin}/maplibre-gl-worker.js`);
  } catch {
    maplibregl.setWorkerUrl('/maplibre-gl-worker.js');
  }
}

interface DestinationTransitMapProps {
  origin: { lat: number; lon: number; label: string };
  destination: { lat: number; lon: number; label: string };
  selectedJourney: MultimodalJourneyOption | null;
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
  layers: [{ id: 'osm-tiles', type: 'raster', source: 'osm', minzoom: 0, maxzoom: 19 }],
};

export default function DestinationTransitMap({
  origin,
  destination,
  selectedJourney,
}: DestinationTransitMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const markersRef = useRef<maplibregl.Marker[]>([]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = new maplibregl.Map({
      container: containerRef.current,
      style: OSM_STYLE,
      center: [destination.lon, destination.lat],
      zoom: 12,
      attributionControl: { compact: true },
    });
    map.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'top-right');

    map.on('load', () => {
      map.addSource('walk-segs', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'walk-segs-line',
        type: 'line',
        source: 'walk-segs',
        paint: {
          'line-color': '#475569',
          'line-width': 3,
          'line-dasharray': [2, 2],
        },
      });

      map.addSource('bus-segs', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'bus-segs-line',
        type: 'line',
        source: 'bus-segs',
        paint: {
          'line-color': '#059669',
          'line-width': 4.5,
          'line-opacity': 0.92,
        },
      });

      map.addSource('metro-segs', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'metro-segs-line',
        type: 'line',
        source: 'metro-segs',
        paint: {
          'line-color': ['get', 'color'],
          'line-width': 5,
          'line-opacity': 0.95,
        },
      });
    });

    mapRef.current = map;
    return () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, [destination.lat, destination.lon]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const update = () => {
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];

      const walkFeatures: GeoJSON.Feature[] = [];
      const busFeatures: GeoJSON.Feature[] = [];
      const metroFeatures: GeoJSON.Feature[] = [];

      const bounds = new maplibregl.LngLatBounds();
      bounds.extend([origin.lon, origin.lat]);
      bounds.extend([destination.lon, destination.lat]);

      // Start & Dest markers
      const mkMarker = (lon: number, lat: number, text: string, bg: string, title: string) => {
        const el = document.createElement('div');
        el.style.cssText = `background:${bg};color:#fff;font-size:10px;font-weight:800;padding:3px 7px;border-radius:999px;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);white-space:nowrap;`;
        el.textContent = text;
        const m = new maplibregl.Marker({ element: el })
          .setLngLat([lon, lat])
          .setPopup(new maplibregl.Popup({ offset: 12 }).setText(title))
          .addTo(map);
        markersRef.current.push(m);
      };

      mkMarker(origin.lon, origin.lat, 'You', '#2563eb', origin.label);
      mkMarker(destination.lon, destination.lat, 'Dest', '#dc2626', destination.label);

      if (selectedJourney) {
        for (const leg of selectedJourney.legs) {
          bounds.extend([leg.from_lon, leg.from_lat]);
          bounds.extend([leg.to_lon, leg.to_lat]);

          if (leg.mode === 'walk') {
            walkFeatures.push({
              type: 'Feature',
              properties: {},
              geometry: {
                type: 'LineString',
                coordinates: [
                  [leg.from_lon, leg.from_lat],
                  [leg.to_lon, leg.to_lat],
                ],
              },
            });
          } else if (leg.mode === 'pmpml') {
            const coords =
              leg.shape && leg.shape.length >= 2
                ? leg.shape
                : [
                    [leg.from_lon, leg.from_lat],
                    [leg.to_lon, leg.to_lat],
                  ];
            busFeatures.push({
              type: 'Feature',
              properties: {},
              geometry: { type: 'LineString', coordinates: coords },
            });
            mkMarker(leg.from_lon, leg.from_lat, `Bus ${leg.bus_no}`, '#059669', `Board: ${leg.from_name}`);
            mkMarker(leg.to_lon, leg.to_lat, 'Drop', '#047857', `Drop: ${leg.to_name}`);
          } else if (leg.mode === 'metro') {
            const color = leg.metro_line === 'aqua' ? '#0284c7' : '#7c3aed';
            const coords =
              leg.shape && leg.shape.length >= 2
                ? leg.shape
                : [
                    [leg.from_lon, leg.from_lat],
                    [leg.to_lon, leg.to_lat],
                  ];
            metroFeatures.push({
              type: 'Feature',
              properties: { color },
              geometry: { type: 'LineString', coordinates: coords },
            });
            mkMarker(leg.from_lon, leg.from_lat, 'Metro', color, `Board Metro: ${leg.from_name}`);
            mkMarker(leg.to_lon, leg.to_lat, 'Exit', color, `Exit Metro: ${leg.to_name}`);
          }
        }
      }

      (map.getSource('walk-segs') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: walkFeatures,
      });
      (map.getSource('bus-segs') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: busFeatures,
      });
      (map.getSource('metro-segs') as maplibregl.GeoJSONSource | undefined)?.setData({
        type: 'FeatureCollection',
        features: metroFeatures,
      });

      map.fitBounds(bounds, { padding: 48, maxZoom: 14.5, duration: 600 });
    };

    if (map.isStyleLoaded()) {
      update();
    } else {
      map.once('load', update);
    }
  }, [origin, destination, selectedJourney]);

  return (
    <div className="pmpml-map-frame" style={{ height: 340, width: '100%' }}>
      <div ref={containerRef} style={{ height: '100%', width: '100%' }} />
      <div className="pmpml-map-legend">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#2563eb', display: 'inline-block' }} /> Start
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#059669', display: 'inline-block' }} /> PMPML
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#7c3aed', display: 'inline-block' }} /> Metro
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span style={{ width: 9, height: 9, borderRadius: 99, background: '#dc2626', display: 'inline-block' }} /> Destination
        </span>
      </div>
    </div>
  );
}
