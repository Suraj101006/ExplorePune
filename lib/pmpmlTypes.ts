/**
 * GTFS-Compatible Data Models for Explore Pune PMPML Public Transport System
 */

export interface PmpmlAgency {
  agency_id: string;
  agency_name: string;
  agency_url: string;
  agency_timezone: string;
  agency_phone?: string;
  agency_email?: string;
}

export interface PmpmlFeedInfo {
  feed_publisher_name: string;
  feed_publisher_url: string;
  feed_lang: string;
  feed_start_date: string;
  feed_end_date: string;
  feed_contact_url?: string;
}

export interface PmpmlStop {
  stop_id: string;
  stop_name: string;
  stop_lat: number;
  stop_lon: number;
  routes: string[]; // route_ids serving this stop
}

export interface PmpmlRoute {
  route_id: string;
  agency_id: string;
  route_short_name: string;
  route_long_name: string;
  route_type: number; // 3 = Bus
  direction_label: string;
  stop_ids: string[]; // Ordered canonical stop sequence
  distance_km: number;
  trip_count: number;
  first_departure: string | null;
  last_departure: string | null;
  typical_duration_min: number | null;
  sample_departures: string[]; // Verified departures from GTFS stop_times
  shape_id: string | null;
}

export interface PmpmlDepot {
  depot_id: string;
  name: string;
  name_mr: string;
  lat: number;
  lon: number;
  type: 'depot' | 'terminal' | 'hub';
  metro_interchange?: string;
}

export interface PmpmlLiveVehiclePosition {
  vehicle_id: string;
  route_id: string;
  lat: number;
  lon: number;
  bearing?: number;
  speed_kmh?: number;
  timestamp: string;
}

export interface PmpmlLiveTrackingStatus {
  available: boolean;
  provider: string;
  checkedAt: string;
  message: string;
  vehicles: PmpmlLiveVehiclePosition[];
}

export interface PmpmlServiceAlert {
  id: string;
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'disruption';
  affected_routes: string[];
  source: string;
  updated_at: string;
}

export interface PmpmlNetworkDataset {
  generated_at: string;
  agency: PmpmlAgency;
  feed_info: PmpmlFeedInfo;
  depots: PmpmlDepot[];
  routes: PmpmlRoute[];
  stops: PmpmlStop[];
}

export interface PmpmlJourneyLeg {
  route_id: string;
  bus_no: string;
  route_name: string;
  boarding_stop: PmpmlStop;
  alighting_stop: PmpmlStop;
  stop_count: number;
  estimated_minutes: number | null;
  first_departure: string | null;
  last_departure: string | null;
}

export interface PmpmlJourneyOption {
  type: 'direct' | 'transfer';
  start_walk_km: number;
  end_walk_km: number;
  total_walk_km: number;
  interchange_stop: PmpmlStop | null;
  legs: PmpmlJourneyLeg[];
  total_bus_minutes: number | null;
  data_source: 'gtfs-static';
}
