import { describe, it, expect } from 'vitest';
import {
  loadPmpmlNetwork,
  getLiveTrackingStatus,
  getRouteSequenceDetails,
  findNearestStopsWithRoutes,
  planPmpmlJourney,
} from '@/lib/pmpmlNetwork';

describe('PMPML Public Transport GTFS Network & Journey Planner', () => {
  it('loads normalized GTFS network with 315 routes, 6745 stops, and 14 depots', () => {
    const { network } = loadPmpmlNetwork();
    expect(network.agency.agency_id).toBe('PMPML');
    expect(network.feed_info.feed_publisher_name).toBe('BLRTransit');
    expect(network.routes.length).toBe(315);
    expect(network.stops.length).toBe(6745);
    expect(network.depots.length).toBe(14);
  });

  it('returns ordered stop sequence and shape geometry for a route', () => {
    const { network } = loadPmpmlNetwork();
    const firstWithStops = network.routes.find((r) => r.stop_ids.length > 5 && r.shape_id);
    expect(firstWithStops).toBeDefined();

    const details = getRouteSequenceDetails(firstWithStops!.route_id);
    expect(details).not.toBeNull();
    expect(details!.stops.length).toBe(firstWithStops!.stop_ids.length);
    expect(details!.shape.length).toBeGreaterThan(5);
  });

  it('finds verified nearby stops around Shaniwar Wada', () => {
    const nearby = findNearestStopsWithRoutes(18.5196, 73.8553, 1.5, 5);
    expect(nearby.length).toBeGreaterThan(0);
    expect(nearby[0].distance_km).toBeLessThan(1.0);
    expect(nearby[0].routes.length).toBeGreaterThan(0);
  });

  it('plans PMPML journey between Shaniwar Wada and Aga Khan Palace', () => {
    const plan = planPmpmlJourney(18.5196, 73.8553, 18.5524, 73.9015);
    expect(plan.origin_stops.length).toBeGreaterThan(0);
    expect(plan.destination_stops.length).toBeGreaterThan(0);
    expect(plan.options.length).toBeGreaterThan(0);
    expect(plan.options[0].legs.length).toBeGreaterThanOrEqual(1);
    expect(plan.options[0].data_source).toBe('gtfs-static');
  });

  it('honestly reports live vehicle tracking as unavailable without simulating buses', () => {
    const live = getLiveTrackingStatus();
    expect(live.available).toBe(false);
    expect(live.vehicles).toEqual([]);
  });
});
