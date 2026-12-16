'use client';

import type { User } from 'firebase/auth';
import type { ChatSession } from './types';

export function getChatStorageKey(uid?: string | null): string {
  return uid ? `explore_pune_chats_${uid}` : 'explore_pune_chats_guest';
}

export function createEmptySession(isMr: boolean): ChatSession {
  const now = Date.now();
  return {
    id: `chat-${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: isMr ? 'नवीन संभाषण' : 'New Chat',
    messages: [],
    rollingSummary: '',
    createdAt: now,
    updatedAt: now,
  };
}

export function loadLocalSessions(uid?: string | null): ChatSession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(getChatStorageKey(uid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((s) => s && typeof s.id === 'string' && Array.isArray(s.messages))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch {
    return [];
  }
}

export function saveLocalSessions(uid: string | null | undefined, sessions: ChatSession[]): void {
  if (typeof window === 'undefined') return;
  try {
    // Keep at most 40 sessions in localStorage
    const trimmed = sessions.slice(0, 40);
    localStorage.setItem(getChatStorageKey(uid), JSON.stringify(trimmed));
  } catch (e) {
    console.warn('Failed to persist chat sessions:', e);
  }
}

export async function fetchRemoteSessions(user: User): Promise<ChatSession[] | null> {
  try {
    const token = await user.getIdToken();
    const res = await fetch('/api/v1/chat/history', {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    if (!res.ok) return null;
    const data = await res.json();
    const list = Array.isArray(data) ? data : data?.sessions;
    if (!Array.isArray(list)) return null;
    return list;
  } catch {
    return null;
  }
}

export async function syncRemoteSession(
  user: User,
  session: ChatSession
): Promise<void> {
  try {
    const token = await user.getIdToken();
    await fetch('/api/v1/chat/history', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        sessionId: session.id,
        title: session.title,
        messages: session.messages.slice(-40),
        rollingSummary: session.rollingSummary || '',
        updatedAt: session.updatedAt,
      }),
    });
  } catch {
    // Non-blocking background sync
  }
}

export async function deleteRemoteSession(user: User, sessionId: string): Promise<void> {
  try {
    const token = await user.getIdToken();
    await fetch(`/api/v1/chat/history?sessionId=${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
  } catch {
    // Non-blocking background sync
  }
}
