export interface TransitData {
  hasTransit?: boolean;
  transitType?: string;
  summaryEn?: string;
  summaryMr?: string;
  nearestMetro?: {
    stationNameEn: string;
    stationNameMr: string;
    lineNameEn?: string;
    lineNameMr?: string;
    distanceKm: number;
    walkingMinutes: number;
    lineColor?: string;
  };
  nearestBus?: {
    stopNameEn: string;
    stopNameMr: string;
    routeNumbers: string[];
    distanceKm?: number;
    walkingMinutes?: number;
  };
  stepByStepEn?: string[];
  stepByStepMr?: string[];
  estimatedMinutes?: number;
  estimatedCostInr?: number;
  ticketInfoEn?: string;
  ticketInfoMr?: string;
}

export interface ChatMessage {
  id: string;
  role: 'me' | 'bot';
  text: string;
  places?: any[];
  transit?: TransitData;
  suggestions?: string[];
  planPayload?: {
    hours: number;
    title: string;
    slugs: string[];
  };
  isGemini?: boolean;
  model?: string;
  isStreaming?: boolean;
  isError?: boolean;
  errorMessage?: string;
  isEmergency?: boolean;
  emergencyData?: {
    title?: string;
    message?: string;
  };
  createdAt?: number;
}

export interface ChatSession {
  id: string;
  title: string;
  messages: ChatMessage[];
  rollingSummary?: string;
  createdAt: number;
  updatedAt: number;
}
