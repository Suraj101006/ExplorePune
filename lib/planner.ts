export type TravelMode = 'walking' | 'cycling' | 'driving' | 'public_transit';

export interface RouteCandidate {
  id: string;
  name: string;
  name_mr?: string;
  slug: string;
  score: number;
  visitDurationMinutes: number;
  entryCost: number | null;
  opensMinuteOfDay?: number;
  closesMinuteOfDay?: number;
  isHoursVerified: boolean;
  tier: 'listed' | 'enriched' | 'verified';
  latitude?: number;
  longitude?: number;
}

export interface PlannerInput {
  startMinuteOfDay: number;
  availableMinutes: number;
  mode: TravelMode;
  budgetPerPerson?: number;
  returnToStart: boolean;
  includeUnverified: boolean;
  userLocName?: string;
}

export interface TravelEstimator {
  (fromId: string, toId: string): { durationMinutes: number; isEstimate: boolean } | null;
}

export interface ItineraryStop {
  placeId: string;
  placeName: string;
  placeName_mr?: string;
  placeSlug: string;
  travelMinutes: number;
  waitMinutes?: number;
  visitMinutes: number;
  startMinuteOfDay?: number;
  endMinuteOfDay?: number;
  entryCost: number | null;
  tier: string;
  transitDetails?: any;
}

export interface PlannerResult {
  feasible: boolean;
  totalDurationMinutes: number;
  bufferMinutes: number;
  knownCost: number;
  unknownCosts: string[];
  warnings: string[];
  stops: ItineraryStop[];
}

function runGreedySelection(
  input: PlannerInput,
  pool: RouteCandidate[],
  getTravel: TravelEstimator,
  enforceHours: boolean,
  timeLimit: number,
  warnings: Set<string>
): {
  stops: ItineraryStop[];
  totalTimeSpent: number;
  accumulatedCost: number;
  unknownCosts: string[];
} {
  const unknownCosts: string[] = [];
  const stops: ItineraryStop[] = [];
  const remaining = [...pool];

  const bufferPerStop = input.mode === 'driving' || input.mode === 'public_transit' ? 10 : 5;
  let currentClock = input.startMinuteOfDay;
  let totalTimeSpent = 0;
  let accumulatedCost = 0;
  let currentLocationId = 'START';

  while (remaining.length > 0) {
    let bestPick: {
      candidate: RouteCandidate;
      travel: { durationMinutes: number; isEstimate: boolean };
      arrival: number;
      startTime: number;
      departure: number;
      waitMinutes: number;
      addedTime: number;
      ratio: number;
    } | null = null;

    for (const cand of remaining) {
      const travel = getTravel(currentLocationId, cand.id);
      if (!travel) continue;

      const arrivalTime = currentClock + travel.durationMinutes;
      const waitMinutes =
        enforceHours && cand.opensMinuteOfDay !== undefined && arrivalTime < cand.opensMinuteOfDay
          ? cand.opensMinuteOfDay - arrivalTime
          : 0;
      const startTime = arrivalTime + waitMinutes;
      const departureTime = startTime + cand.visitDurationMinutes;

      if (enforceHours && cand.closesMinuteOfDay !== undefined && departureTime > cand.closesMinuteOfDay) {
        continue;
      }

      const returnTravelMinutes = input.returnToStart
        ? (getTravel(cand.id, 'START')?.durationMinutes ?? 0)
        : 0;

      // Avoid waiting > 90 minutes at a closed gate if other open options exist
      if (enforceHours && waitMinutes > 90 && stops.length === 0 && remaining.length > 1) {
        continue;
      }

      const legTime = travel.durationMinutes + waitMinutes + cand.visitDurationMinutes + bufferPerStop;

      if (totalTimeSpent + legTime + returnTravelMinutes > timeLimit) {
        continue;
      }

      if (input.budgetPerPerson !== undefined) {
        if (input.budgetPerPerson === 0 && cand.entryCost === null) {
          continue;
        }
        if (cand.entryCost !== null && accumulatedCost + cand.entryCost > input.budgetPerPerson) {
          continue;
        }
      }

      const efficiencyRatio = cand.score / Math.max(1, legTime);
      if (!bestPick || efficiencyRatio > bestPick.ratio) {
        bestPick = {
          candidate: cand,
          travel,
          arrival: arrivalTime,
          startTime,
          departure: departureTime,
          waitMinutes,
          addedTime: legTime,
          ratio: efficiencyRatio,
        };
      }
    }

    if (!bestPick) break;

    const { candidate, travel, startTime, departure, waitMinutes, addedTime } = bestPick;

    stops.push({
      placeId: candidate.id,
      placeName: candidate.name,
      placeName_mr: candidate.name_mr,
      placeSlug: candidate.slug,
      travelMinutes: travel.durationMinutes,
      waitMinutes,
      visitMinutes: candidate.visitDurationMinutes,
      startMinuteOfDay: startTime,
      endMinuteOfDay: departure,
      entryCost: candidate.entryCost,
      tier: candidate.tier,
    });

    if (candidate.entryCost === null) {
      unknownCosts.push(candidate.name);
    } else {
      accumulatedCost += candidate.entryCost;
    }

    if (!candidate.isHoursVerified) {
      warnings.add(`Visiting hours for ${candidate.name} are unverified.`);
    }
    if (travel.isEstimate) {
      warnings.add('One or more travel legs use straight-line estimations.');
    }

    currentClock += addedTime;
    totalTimeSpent += addedTime;
    currentLocationId = candidate.id;
    remaining.splice(remaining.indexOf(candidate), 1);
  }

  return { stops, totalTimeSpent, accumulatedCost, unknownCosts };
}

export function buildItinerary(
  input: PlannerInput,
  candidates: RouteCandidate[],
  getTravel: TravelEstimator
): PlannerResult {
  const warnings = new Set<string>();
  const timeLimit = Math.max(input.availableMinutes, Math.floor(input.availableMinutes * 0.92));

  let candidatePool = input.includeUnverified
    ? [...candidates]
    : candidates.filter((c) => c.isHoursVerified);

  // If strict verified filter leaves nothing, fall back with explicit warning
  if (candidatePool.length === 0 && candidates.length > 0) {
    candidatePool = [...candidates];
    warnings.add('No verified-hours-only spots matched your filters; showing all available Pune spots.');
  }

  // Pass 1: Strict hours + budget + 92% time limit
  let run = runGreedySelection(input, candidatePool, getTravel, true, timeLimit, warnings);

  // Pass 2: If 0 stops fit (e.g. tight 60-min window or late evening start), relax hours/wait cap
  if (run.stops.length === 0 && candidatePool.length > 0) {
    const relaxedTimeLimit = Math.max(input.availableMinutes, 90);
    run = runGreedySelection(input, candidatePool, getTravel, false, relaxedTimeLimit, warnings);
    if (run.stops.length > 0) {
      warnings.add('Schedule adjusted to fit your selected time window—verify opening hours before departing.');
    }
  }

  // Pass 3: Last-resort pick closest/highest-scoring candidate within budget so plan is never empty
  if (run.stops.length === 0 && candidatePool.length > 0) {
    const budgetOk = candidatePool.filter(
      (c) =>
        input.budgetPerPerson === undefined ||
        (c.entryCost !== null && c.entryCost <= input.budgetPerPerson) ||
        (input.budgetPerPerson > 0 && c.entryCost === null)
    );
    const pick = (budgetOk.length > 0 ? budgetOk : candidatePool).sort((a, b) => b.score - a.score)[0];
    if (pick) {
      const t = getTravel('START', pick.id) ?? { durationMinutes: 15, isEstimate: true };
      const visitMins = Math.min(pick.visitDurationMinutes, Math.max(30, input.availableMinutes - t.durationMinutes));
      const startMin = input.startMinuteOfDay + t.durationMinutes;
      run = {
        stops: [
          {
            placeId: pick.id,
            placeName: pick.name,
            placeName_mr: pick.name_mr,
            placeSlug: pick.slug,
            travelMinutes: t.durationMinutes,
            waitMinutes: 0,
            visitMinutes: visitMins,
            startMinuteOfDay: startMin,
            endMinuteOfDay: startMin + visitMins,
            entryCost: pick.entryCost,
            tier: pick.tier,
          },
        ],
        totalTimeSpent: t.durationMinutes + visitMins,
        accumulatedCost: pick.entryCost ?? 0,
        unknownCosts: pick.entryCost === null ? [pick.name] : [],
      };
      warnings.add('Selected the closest single highlight for your short/late time window.');
    }
  }

  return {
    feasible: run.stops.length > 0,
    totalDurationMinutes: run.totalTimeSpent,
    bufferMinutes: Math.max(0, input.availableMinutes - run.totalTimeSpent),
    knownCost: run.accumulatedCost,
    unknownCosts: run.unknownCosts,
    warnings: Array.from(warnings),
    stops: run.stops,
  };
}
