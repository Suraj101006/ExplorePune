import React from 'react';
import { notFound } from 'next/navigation';
import { isFeatureEnabled } from '@/lib/featureFlags';
import GroupVoteClient from '@/components/GroupVoteClient';

export const dynamic = 'force-dynamic';

export default async function GroupVotePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  if (!isFeatureEnabled('groupVoting')) {
    notFound();
  }

  const { token } = await params;
  return <GroupVoteClient token={token} />;
}
