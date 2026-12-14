import type { Metadata } from 'next';
import { getAllPlaces } from '@/lib/experience/selectors';
import PmpmlTransportHub from '@/components/pmpml/PmpmlTransportHub';

export const metadata: Metadata = {
  title: 'PMPML Bus Routes, Stops & Journey Planner | Explore Pune',
  description:
    'Search 315 verified PMPML bus routes, 6,745 bus stops with GPS coordinates, route-wise stop sequences, depots, and tourist bus connections across Pune.',
};

interface PmpmlPageProps {
  searchParams: Promise<{ from?: string; to?: string }>;
}

export default async function PmpmlPage({ searchParams }: PmpmlPageProps) {
  const params = await searchParams;
  const places = getAllPlaces();

  return (
    <main className="min-h-screen bg-[#f7f4ee]">
      <PmpmlTransportHub
        places={places}
        initialFromSlug={params.from}
        initialToSlug={params.to}
      />
    </main>
  );
}
