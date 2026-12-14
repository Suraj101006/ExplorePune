'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { Bus, MapPin, ArrowRight } from 'lucide-react';

interface NearestStopResult {
  stop: {
    stop_id: string;
    stop_name: string;
    stop_lat: number;
    stop_lon: number;
  };
  distance_km: number;
  routes: Array<{
    route_id: string;
    bus_no: string;
    route_name: string;
  }>;
}

interface PlacePmpmlTransitCardProps {
  slug: string;
  name: string;
  latitude: number;
  longitude: number;
  isMr?: boolean;
}

export default function PlacePmpmlTransitCard({
  slug,
  name,
  latitude,
  longitude,
  isMr = false,
}: PlacePmpmlTransitCardProps) {
  const [stops, setStops] = useState<NearestStopResult[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(
      `/api/v1/pmpml?action=nearest_stops&lat=${latitude}&lon=${longitude}&radius=2.0&limit=4`
    )
      .then((r) => r.json())
      .then((data) => {
        if (!cancelled && data.success) {
          setStops(data.stops || []);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, [latitude, longitude]);

  if (!loaded || stops.length === 0) return null;

  return (
    <div className="pmpml-place-card">
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Bus className="h-4 w-4" style={{ color: 'var(--primary)' }} />
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: 'var(--foreground)' }}>
            {isMr
              ? `${name} जवळील पीएमपीएमएल बस थांबे`
              : `Nearest Verified PMPML Bus Stops`}
          </h3>
        </div>
        <Link
          href={`/pmpml?to=${encodeURIComponent(slug)}`}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            borderRadius: 10,
            background: 'var(--primary)',
            color: '#ffffff',
            padding: '7px 12px',
            fontSize: 12,
            fontWeight: 700,
            textDecoration: 'none',
          }}
        >
          <span>{isMr ? 'बस प्रवास नियोजन' : 'Plan PMPML Bus Here'}</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="pmpml-place-stops-grid">
        {stops.map((item) => (
          <div key={item.stop.stop_id} className="pmpml-place-stop-item">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontWeight: 700, color: 'var(--foreground)', gap: 8 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--primary)' }} />
                {item.stop.stop_name}
              </span>
              <span style={{ color: 'var(--primary)', whiteSpace: 'nowrap' }}>{item.distance_km} km</span>
            </div>
            {item.routes.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginTop: 8 }}>
                {item.routes.slice(0, 8).map((r) => (
                  <span
                    key={r.route_id}
                    title={r.route_name}
                    className="pmpml-route-tag"
                  >
                    {r.bus_no}
                  </span>
                ))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
