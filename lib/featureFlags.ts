/**
 * Centralized Feature Flags for Explore Pune staged rollouts.
 * Feature C: Heritage Audio Walks (NEXT_PUBLIC_FEATURE_AUDIO_WALKS)
 * Feature B: Group Trip Voting (NEXT_PUBLIC_FEATURE_GROUP_VOTING)
 * Feature A: Monsoon & Ghat Safety Calendar (NEXT_PUBLIC_FEATURE_SAFETY_CALENDAR)
 */

export type ExploreFeatureKey = 'audioWalks' | 'groupVoting' | 'safetyCalendar';

export function isFeatureEnabled(feature: ExploreFeatureKey): boolean {
  switch (feature) {
    case 'audioWalks':
      return process.env.NEXT_PUBLIC_FEATURE_AUDIO_WALKS !== 'false';
    case 'groupVoting':
      return process.env.NEXT_PUBLIC_FEATURE_GROUP_VOTING !== 'false';
    case 'safetyCalendar':
      return process.env.NEXT_PUBLIC_FEATURE_SAFETY_CALENDAR !== 'false';
    default:
      return false;
  }
}
