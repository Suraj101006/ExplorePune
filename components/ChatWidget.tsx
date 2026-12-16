'use client';
/* eslint-disable @next/next/no-img-element */

import { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { useRouter, usePathname } from 'next/navigation';
import {
  Train,
  Ticket,
  Compass,
  RotateCcw,
  Copy,
  Check,
  Square,
  RefreshCw,
  Pencil,
  ThumbsUp,
  ThumbsDown,
  PanelLeft,
  Mic,
  MicOff,
  ArrowDown,
  Send,
  Volume2,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { useLanguage } from '@/lib/LanguageContext';
import { useAuth } from '@/lib/useAuth';
import LocationPickerModal from '@/components/LocationPickerModal';
import { getStoredUserLocation, UserSavedLocation } from '@/lib/userLocation';
import { ALL_STRUCTURED_PLACES } from '@/lib/chatKnowledgeEngine';
import BrandLogo from '@/components/BrandLogo';
import ChatMarkdown from '@/components/chat/ChatMarkdown';
import ChatPlaceCard from '@/components/chat/ChatPlaceCard';
import ChatSidebar from '@/components/chat/ChatSidebar';
import EmergencyCard from '@/components/chat/EmergencyCard';
import {
  createEmptySession,
  loadLocalSessions,
  saveLocalSessions,
  fetchRemoteSessions,
  syncRemoteSession,
  deleteRemoteSession,
} from '@/components/chat/chatStorage';
import type { ChatMessage, ChatSession } from '@/components/chat/types';

type SpeechLang = 'en-IN' | 'mr-IN' | 'hi-IN';

export default function ChatWidget() {
  const router = useRouter();
  const pathname = usePathname() || '/';
  const { lang, isMr, t } = useLanguage();
  const { user } = useAuth();
  const uid = user?.uid || null;

  const [open, setOpen] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState('');

  // Multi-session chat history
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [hydratedUid, setHydratedUid] = useState<string | undefined>(undefined);

  // Location state
  const [userLocation, setUserLocation] = useState<{ lat: number; lng: number } | null>(null);
  const [savedLoc, setSavedLoc] = useState<UserSavedLocation | null>(null);
  const [isLocationModalOpen, setIsLocationModalOpen] = useState(false);

  // Interaction & UI helpers
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [speakingId, setSpeakingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Record<string, 'up' | 'down'>>({});
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [showScrollBottom, setShowScrollBottom] = useState(false);
  const [errorBanner, setErrorBanner] = useState<{ message: string; retryText: string } | null>(null);
  const [mobileKeyboardHeight, setMobileKeyboardHeight] = useState(0);

  // Edit last user message state
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingText, setEditingText] = useState('');

  // Voice input (Web Speech API)
  const [speechSupported, setSpeechSupported] = useState(false);
  const [listening, setListening] = useState(false);
  const [speechLang, setSpeechLang] = useState<SpeechLang>(isMr ? 'mr-IN' : 'en-IN');
  const recognitionRef = useRef<any>(null);

  const endRef = useRef<HTMLDivElement>(null);
  const chatLogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Contextual place awareness when opened on /places/[slug]
  const currentPlaceContext = useMemo(() => {
    if (!pathname.startsWith('/places/')) return null;
    const slug = pathname.replace('/places/', '').split('/')[0]?.trim();
    if (!slug) return null;
    return ALL_STRUCTURED_PLACES.find((p) => p.slug === slug) || null;
  }, [pathname]);

  // Detect Web Speech API support
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    setSpeechSupported(Boolean(SR));
  }, []);

  useEffect(() => {
    setSpeechLang(isMr ? 'mr-IN' : 'en-IN');
  }, [isMr]);

  // Load sessions for current user or guest
  useEffect(() => {
    const scopeKey = uid || 'guest';
    if (hydratedUid === scopeKey) return;

    const local = loadLocalSessions(uid);
    if (local.length > 0) {
      setSessions(local);
      setActiveSessionId(local[0].id);
    } else {
      const fresh = createEmptySession(isMr);
      setSessions([fresh]);
      setActiveSessionId(fresh.id);
      saveLocalSessions(uid, [fresh]);
    }
    setHydratedUid(scopeKey);

    if (user) {
      fetchRemoteSessions(user).then((remote) => {
        if (!remote || remote.length === 0) return;
        setSessions((prev) => {
          const map = new Map<string, ChatSession>();
          for (const s of prev) map.set(s.id, s);
          for (const r of remote) {
            const existing = map.get(r.id);
            if (!existing || (r.updatedAt || 0) > (existing.updatedAt || 0)) {
              map.set(r.id, r);
            }
          }
          const merged = Array.from(map.values()).sort(
            (a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)
          );
          saveLocalSessions(uid, merged);
          return merged;
        });
      });
    }
  }, [uid, user, hydratedUid, isMr]);

  const activeSession = useMemo(() => {
    return sessions.find((s) => s.id === activeSessionId) || sessions[0] || null;
  }, [sessions, activeSessionId]);

  const messages = activeSession?.messages || [];

  // Persist sessions whenever they change
  useEffect(() => {
    if (!hydratedUid || sessions.length === 0) return;
    saveLocalSessions(uid, sessions);
  }, [sessions, uid, hydratedUid]);

  // Helper to update a specific session
  const updateSession = useCallback(
    (sessionId: string, updater: (s: ChatSession) => ChatSession, syncRemote = false) => {
      setSessions((prev) => {
        const next = prev.map((s) => (s.id === sessionId ? updater(s) : s));
        if (syncRemote && user) {
          const updated = next.find((s) => s.id === sessionId);
          if (updated) syncRemoteSession(user, updated);
        }
        return next;
      });
    },
    [user]
  );

  // Sync user saved locality
  useEffect(() => {
    const loc = getStoredUserLocation();
    if (loc) {
      setSavedLoc(loc);
      setUserLocation({ lat: loc.lat, lng: loc.lng });
    }

    const handleLocChanged = (e: any) => {
      const updated = e.detail || getStoredUserLocation();
      if (updated) {
        setSavedLoc(updated);
        setUserLocation({ lat: updated.lat, lng: updated.lng });
      }
    };

    window.addEventListener('explore-pune-location-changed', handleLocChanged);
    return () => window.removeEventListener('explore-pune-location-changed', handleLocChanged);
  }, []);

  // Instant open & input auto-focus
  useEffect(() => {
    if (open) {
      setTimeout(() => {
        inputRef.current?.focus();
        endRef.current?.scrollIntoView({ behavior: 'auto' });
      }, 40);
    }
  }, [open]);

  // Mobile Keyboard & VisualViewport resize handling
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;

    const handleViewportChange = () => {
      if (!window.visualViewport) return;
      if (window.innerWidth <= 768) {
        const vpHeight = window.visualViewport.height;
        const offsetTop = window.visualViewport.offsetTop;
        const winHeight = window.innerHeight;
        const kbHeight = Math.max(0, winHeight - vpHeight - offsetTop);
        setMobileKeyboardHeight(kbHeight);

        if (kbHeight > 60) {
          setTimeout(() => {
            endRef.current?.scrollIntoView({ behavior: 'smooth' });
          }, 80);
        }
      } else {
        setMobileKeyboardHeight(0);
      }
    };

    window.visualViewport.addEventListener('resize', handleViewportChange);
    window.visualViewport.addEventListener('scroll', handleViewportChange);
    return () => {
      window.visualViewport?.removeEventListener('resize', handleViewportChange);
      window.visualViewport?.removeEventListener('scroll', handleViewportChange);
    };
  }, []);

  // Prevent background body scroll on mobile/tablet when chat is open
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (open && window.innerWidth <= 768) {
      const origOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
      return () => {
        document.body.style.overflow = origOverflow;
      };
    }
  }, [open]);

  // Close chat on Escape key press
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open]);

  // Auto-resize textarea
  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [input]);

  // Smart auto-scroll observer
  const handleChatLogScroll = () => {
    if (!chatLogRef.current) return;
    const { scrollTop, scrollHeight, clientHeight } = chatLogRef.current;
    const nearBottom = scrollHeight - scrollTop - clientHeight < 100;
    setIsNearBottom(nearBottom);
    setShowScrollBottom(!nearBottom && messages.length > 0);
  };

  useEffect(() => {
    if (!open) return;
    if (isNearBottom) {
      endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      setShowScrollBottom(false);
    } else if (messages.length > 0) {
      setShowScrollBottom(true);
    }
  }, [messages, isNearBottom, open]);

  // Speech synthesis audio listener
  function handleSpeak(id: string, text: string) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (speakingId === id) {
      window.speechSynthesis.cancel();
      setSpeakingId(null);
      return;
    }
    window.speechSynthesis.cancel();
    setSpeakingId(id);
    const cleanText = text
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[*_#`]/g, '')
      .replace(/[\n\r]+/g, ' ')
      .trim();
    const utterance = new SpeechSynthesisUtterance(cleanText);
    utterance.lang = isMr ? 'mr-IN' : 'en-IN';
    utterance.rate = isMr ? 0.92 : 0.96;
    utterance.onend = () => setSpeakingId(null);
    utterance.onerror = () => setSpeakingId(null);
    window.speechSynthesis.speak(utterance);
  }

  // Web Speech API voice input
  function toggleVoiceInput() {
    if (!speechSupported) return;
    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    const recognition = new SR();
    recognition.lang = speechLang;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      setInput(transcript);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    recognition.start();
  }

  function stopStreaming() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setBusy(false);
    if (activeSession) {
      updateSession(
        activeSession.id,
        (s) => ({
          ...s,
          messages: s.messages.map((m) => (m.isStreaming ? { ...m, isStreaming: false } : m)),
          updatedAt: Date.now(),
        }),
        true
      );
    }
  }

  // Core SSE streaming request
  async function executeChatRequest(
    message: string,
    baseMessages: ChatMessage[],
    sessionId: string,
    rollingSummary?: string,
    locationOverride?: { lat: number; lng: number }
  ) {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const abortController = new AbortController();
    abortControllerRef.current = abortController;

    setBusy(true);
    setErrorBanner(null);

    const activeLoc =
      locationOverride || (savedLoc ? { lat: savedLoc.lat, lng: savedLoc.lng } : userLocation);

    const botMsgId = `b-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const userTitle =
      baseMessages.filter((m) => m.role === 'me').length === 1
        ? message.slice(0, 42) + (message.length > 42 ? '…' : '')
        : undefined;

    // Insert streaming placeholder bot message
    const initialBotMsg: ChatMessage = {
      id: botMsgId,
      role: 'bot',
      text: '',
      isStreaming: true,
      createdAt: Date.now(),
    };

    updateSession(sessionId, (s) => ({
      ...s,
      title: userTitle || s.title,
      messages: [...baseMessages, initialBotMsg],
      updatedAt: Date.now(),
    }));

    // Up to last 20 messages for multi-turn memory
    const historyPayload = baseMessages
      .slice(0, -1) // exclude current user message since it's sent as `message`
      .filter((m) => !m.isError && m.text.trim().length > 0)
      .slice(-20)
      .map((m) => ({
        role: m.role === 'me' ? ('user' as const) : ('model' as const),
        text: m.text.slice(0, 2000),
      }));

    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
      };
      if (user) {
        try {
          const token = await user.getIdToken();
          headers.Authorization = `Bearer ${token}`;
        } catch {
          // Proceed without auth header if token fetch fails
        }
      }

      const res = await fetch('/api/v1/chat', {
        method: 'POST',
        headers,
        signal: abortController.signal,
        body: JSON.stringify({
          message,
          history: historyPayload,
          rollingSummary: rollingSummary || undefined,
          stream: true,
          lang,
          userLocation: activeLoc || undefined,
          currentPath: pathname,
          sessionId,
        }),
      });

      if (!res.ok) {
        const errJson = await res.json().catch(() => null);
        const errMsg =
          errJson?.error?.message ||
          errJson?.reply ||
          (isMr ? `सर्व्हर त्रुटी (${res.status})` : `Request failed (${res.status})`);
        throw new Error(errMsg);
      }

      const contentType = res.headers.get('content-type') || '';

      // Handle real SSE stream
      if (contentType.includes('text/event-stream') && res.body) {
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        let currentEvent = 'message';
        let accumulatedText = '';
        let nextRollingSummary = rollingSummary || '';

        const applyBotPatch = (patch: Partial<ChatMessage>) => {
          updateSession(sessionId, (s) => ({
            ...s,
            rollingSummary: nextRollingSummary,
            messages: s.messages.map((m) => (m.id === botMsgId ? { ...m, ...patch } : m)),
            updatedAt: Date.now(),
          }));
        };

        const processBlock = (rawBlock: string) => {
          const lines = rawBlock.split(/\r?\n/);
          let eventName = currentEvent;
          const dataLines: string[] = [];

          for (const line of lines) {
            if (line.startsWith('event:')) {
              eventName = line.slice(6).trim();
            } else if (line.startsWith('data:')) {
              dataLines.push(line.slice(5).trimStart());
            }
          }

          if (dataLines.length === 0) return;
          const dataStr = dataLines.join('\n');
          if (dataStr === '[DONE]') {
            applyBotPatch({ isStreaming: false });
            return;
          }

          let payload: any = dataStr;
          try {
            payload = JSON.parse(dataStr);
          } catch {
            // Plain text fallback
          }

          switch (eventName) {
            case 'meta': {
              if (payload && typeof payload === 'object') {
                if (typeof payload.rollingSummary === 'string') {
                  nextRollingSummary = payload.rollingSummary;
                }
                applyBotPatch({
                  model: payload.model,
                  isGemini: payload.isGemini,
                });
              }
              break;
            }
            case 'token': {
              const delta =
                typeof payload === 'string'
                  ? payload
                  : payload?.token ?? payload?.delta ?? payload?.text ?? '';
              if (delta) {
                accumulatedText += delta;
                applyBotPatch({ text: accumulatedText, isStreaming: true });
              }
              break;
            }
            case 'places': {
              const places = Array.isArray(payload) ? payload : payload?.places;
              if (Array.isArray(places)) {
                applyBotPatch({ places });
              }
              break;
            }
            case 'followups': {
              const list = Array.isArray(payload)
                ? payload
                : payload?.followups || payload?.suggestions;
              if (Array.isArray(list)) {
                applyBotPatch({ suggestions: list.slice(0, 3) });
              }
              break;
            }
            case 'emergency': {
              applyBotPatch({
                isEmergency: true,
                emergencyData:
                  payload && typeof payload === 'object'
                    ? { title: payload.title, message: payload.message }
                    : undefined,
              });
              break;
            }
            case 'error': {
              const errMsg =
                (typeof payload === 'object' ? payload?.message || payload?.error : payload) ||
                (isMr ? 'संदेश मिळवताना त्रुटी आली.' : 'Something went wrong while streaming.');
              setErrorBanner({ message: String(errMsg), retryText: message });
              applyBotPatch({
                isStreaming: false,
                isError: !accumulatedText,
                text: accumulatedText || String(errMsg),
              });
              break;
            }
            case 'done': {
              if (payload && typeof payload === 'object') {
                if (typeof payload.rollingSummary === 'string') {
                  nextRollingSummary = payload.rollingSummary;
                }
                applyBotPatch({
                  isStreaming: false,
                  transit: payload.transit,
                  planPayload: payload.planPayload,
                });
              } else {
                applyBotPatch({ isStreaming: false });
              }
              break;
            }
            default: {
              // Generic data-only SSE event fallback
              if (typeof payload === 'object' && payload !== null) {
                if (typeof payload.token === 'string' || typeof payload.delta === 'string') {
                  accumulatedText += payload.token ?? payload.delta;
                  applyBotPatch({ text: accumulatedText, isStreaming: true });
                } else if (typeof payload.reply === 'string') {
                  accumulatedText = payload.reply;
                  applyBotPatch({
                    text: accumulatedText,
                    places: payload.places,
                    suggestions: payload.suggestions,
                    transit: payload.transit,
                    planPayload: payload.planPayload,
                    isGemini: payload.isGemini,
                    model: payload.model,
                    isEmergency: Boolean(payload.emergency),
                    isStreaming: false,
                  });
                }
              }
              break;
            }
          }
        };

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const parts = buffer.split(/\r?\n\r?\n/);
          buffer = parts.pop() || '';
          for (const block of parts) {
            if (block.trim()) processBlock(block);
          }
        }
        if (buffer.trim()) {
          processBlock(buffer);
        }

        // Finalize streaming & sync to backend history
        updateSession(
          sessionId,
          (s) => ({
            ...s,
            rollingSummary: nextRollingSummary,
            messages: s.messages.map((m) =>
              m.id === botMsgId ? { ...m, isStreaming: false } : m
            ),
            updatedAt: Date.now(),
          }),
          true
        );
      } else {
        // Fallback for non-streaming JSON responses
        const data = await res.json();
        const replyText =
          data.reply ||
          (isMr
            ? 'माहिती मिळाली नाही. कृपया पुन्हा विचारून पहा.'
            : 'Could not fetch details. Please try asking again.');

        updateSession(
          sessionId,
          (s) => ({
            ...s,
            rollingSummary:
              typeof data.rollingSummary === 'string' ? data.rollingSummary : s.rollingSummary,
            messages: s.messages.map((m) =>
              m.id === botMsgId
                ? {
                    ...m,
                    text: replyText,
                    places: data.places,
                    transit: data.transit,
                    suggestions: Array.isArray(data.suggestions)
                      ? data.suggestions.slice(0, 3)
                      : data.followups?.slice(0, 3),
                    planPayload: data.planPayload,
                    isGemini: data.isGemini,
                    model: data.model,
                    isEmergency: Boolean(data.emergency),
                    isStreaming: false,
                  }
                : m
            ),
            updatedAt: Date.now(),
          }),
          true
        );
      }
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
      const errText =
        err?.message ||
        (isMr
          ? 'माहिती मिळवण्यात अडचण येत आहे. कृपया पुन्हा प्रयत्न करा.'
          : "I'm having trouble responding right now. Please try again.");

      setErrorBanner({ message: errText, retryText: message });
      updateSession(sessionId, (s) => ({
        ...s,
        messages: s.messages.map((m) =>
          m.id === botMsgId
            ? {
                ...m,
                text: errText,
                isStreaming: false,
                isError: true,
              }
            : m
        ),
        updatedAt: Date.now(),
      }));
    } finally {
      setBusy(false);
      abortControllerRef.current = null;
    }
  }

  // Send new user message
  async function send(text: string, locationOverride?: { lat: number; lng: number }) {
    const message = text.trim();
    if (!message || busy || !activeSession) return;

    setInput('');
    setEditingMsgId(null);
    setIsNearBottom(true);

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: 'me',
      text: message,
      createdAt: Date.now(),
    };

    const nextMessages = [...activeSession.messages.filter((m) => !m.isError), userMsg];
    await executeChatRequest(
      message,
      nextMessages,
      activeSession.id,
      activeSession.rollingSummary,
      locationOverride
    );
  }

  // Regenerate last assistant response
  async function handleRegenerate() {
    if (busy || !activeSession) return;
    const msgs = activeSession.messages;
    const lastUserIdx = [...msgs].reverse().findIndex((m) => m.role === 'me');
    if (lastUserIdx === -1) return;
    const actualUserIdx = msgs.length - 1 - lastUserIdx;
    const userMsg = msgs[actualUserIdx];
    const truncated = msgs.slice(0, actualUserIdx + 1);
    await executeChatRequest(
      userMsg.text,
      truncated,
      activeSession.id,
      activeSession.rollingSummary
    );
  }

  // Edit last user message and resend from that point
  async function handleSaveEdit(msgId: string) {
    const trimmed = editingText.trim();
    if (!trimmed || busy || !activeSession) return;
    const idx = activeSession.messages.findIndex((m) => m.id === msgId);
    if (idx === -1) return;

    const updatedUserMsg: ChatMessage = {
      ...activeSession.messages[idx],
      text: trimmed,
    };
    const truncated = [...activeSession.messages.slice(0, idx), updatedUserMsg];
    setEditingMsgId(null);
    setEditingText('');
    await executeChatRequest(
      trimmed,
      truncated,
      activeSession.id,
      activeSession.rollingSummary
    );
  }

  // Thumbs up / thumbs down feedback API
  async function handleFeedback(msg: ChatMessage, rating: 'up' | 'down') {
    setFeedback((prev) => ({ ...prev, [msg.id]: rating }));
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (user) {
        const token = await user.getIdToken().catch(() => null);
        if (token) headers.Authorization = `Bearer ${token}`;
      }
      await fetch('/api/v1/chat/feedback', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          messageId: msg.id,
          rating,
          messageText: msg.text.slice(0, 500),
          sessionId: activeSession?.id,
          lang,
        }),
      });
    } catch {
      // Non-blocking feedback
    }
  }

  // Session management handlers
  function handleNewChat() {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setBusy(false);
    setErrorBanner(null);
    setEditingMsgId(null);
    const fresh = createEmptySession(isMr);
    setSessions((prev) => [fresh, ...prev]);
    setActiveSessionId(fresh.id);
    setTimeout(() => inputRef.current?.focus(), 50);
  }

  function handleSelectSession(id: string) {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    setBusy(false);
    setErrorBanner(null);
    setEditingMsgId(null);
    setActiveSessionId(id);
  }

  function handleRenameSession(id: string, title: string) {
    updateSession(id, (s) => ({ ...s, title, updatedAt: Date.now() }), true);
  }

  function handleDeleteSession(id: string) {
    if (user) deleteRemoteSession(user, id);
    setSessions((prev) => {
      const remaining = prev.filter((s) => s.id !== id);
      if (remaining.length === 0) {
        const fresh = createEmptySession(isMr);
        setActiveSessionId(fresh.id);
        return [fresh];
      }
      if (id === activeSessionId) {
        setActiveSessionId(remaining[0].id);
      }
      return remaining;
    });
  }

  function handleCopy(id: string, text: string) {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    }
  }

  function handleOpenInTripPlanner(plan: { hours: number; title: string; slugs: string[] }) {
    try {
      localStorage.setItem('pune_chat_draft_itinerary', JSON.stringify(plan));
    } catch {}
    router.push(`/planner?from=chat&hours=${plan.hours}&slugs=${plan.slugs.join(',')}`);
    setOpen(false);
  }

  function handleNearMeClick() {
    if (savedLoc) {
      const queryText = isMr
        ? `${savedLoc.nameMr} परिसरावरून सर्वात जवळची पुणे पर्यटन स्थळे कोणती आहेत?`
        : `What attractions are closest to my neighborhood (${savedLoc.nameEn})?`;
      send(queryText, { lat: savedLoc.lat, lng: savedLoc.lng });
      return;
    }
    setIsLocationModalOpen(true);
  }

  // Starter prompts (place-specific when on /places/[slug], general Pune otherwise)
  const starterPrompts = useMemo(() => {
    if (currentPlaceContext) {
      const pName = isMr && currentPlaceContext.name_mr
        ? currentPlaceContext.name_mr
        : currentPlaceContext.name;
      return isMr
        ? [
            { label: `⏰ ${pName} ची वेळ व प्रवेश शुल्क`, q: `${pName} ची वेळ आणि प्रवेश शुल्क किती आहे?` },
            { label: `🚌 ${pName} ला कसे जावे?`, q: `${pName} ला मेट्रो किंवा पीएमपीएमएल बसने कसे जावे?` },
            { label: `📜 ${pName} चा इतिहास`, q: `${pName} बद्दल ऐतिहासिक माहिती व वैशिष्ट्ये सांगा.` },
            { label: `📍 ${pName} जवळील ठिकाणे`, q: `${pName} जवळ पाहण्यासारखी कोणती ठिकाणे आहेत?` },
            { label: `🗺️ ४ तासांची सहल आखा`, q: `${pName} पासून सुरू होणारी ४ तासांची सहल आखा.` },
          ]
        : [
            { label: `⏰ ${pName} timings & entry fee`, q: `What are the verified timings and entry fee for ${pName}?` },
            { label: `🚌 How to reach ${pName}`, q: `How do I reach ${pName} by Pune Metro or PMPML bus?` },
            { label: `📜 History of ${pName}`, q: `Tell me the history and highlights of ${pName}.` },
            { label: `📍 Places near ${pName}`, q: `What attractions are near ${pName}?` },
            { label: `🗺️ Plan a trip with ${pName}`, q: `Plan a 4-hour Pune itinerary including ${pName}.` },
          ];
    }

    return isMr
      ? [
          { label: '🏰 पुण्यातील सर्वोत्तम किल्ले', q: 'पुण्यातील सर्वोत्तम किल्ले कोणते आहेत?' },
          { label: '🏛️ ऐतिहासिक वास्तू व वाडे', q: 'पुण्यातील प्रसिद्ध ऐतिहासिक वास्तू सांगा' },
          { label: '🛕 प्रसिद्ध मंदिरे', q: 'पुण्यातील मानाची मंदिरे व गणपती देवस्थाने कोणती?' },
          { label: '🌿 निसर्गरम्य टेकड्या व तलाव', q: 'पुण्यातील निसर्गरम्य टेकड्या व तलाव सांगा' },
          { label: '🗺️ ४ तासांची सहल आखा', q: 'माझ्याकडे ४ तास आहेत, पुण्याची सहल आखा' },
          { label: '📍 माझ्याजवळील ठिकाणे', action: 'near_me' as const },
        ]
      : [
          { label: '🏰 Best Forts in Pune', q: 'What are the best forts to visit in Pune?' },
          { label: '🏛️ Historic Wadas & Heritage', q: 'Tell me about historic wadas and heritage places in Pune' },
          { label: '🛕 Famous Temples', q: 'What are the famous temples and religious places in Pune?' },
          { label: '🌿 Nature & Tekdis', q: 'Scenic nature spots, tekdis and lakes in Pune' },
          { label: '🗺️ Plan a 4-Hour Trip', q: 'I have 4 hours in Pune, plan my trip' },
          { label: '📍 Places Near Me', action: 'near_me' as const },
        ];
  }, [currentPlaceContext, isMr]);

  // Identify last user and last bot message IDs for edit/regenerate controls
  const lastUserMsgId = [...messages].reverse().find((m) => m.role === 'me')?.id;
  const lastBotMsgId = [...messages].reverse().find((m) => m.role === 'bot' && !m.isError)?.id;

  return (
    <>
      {/* Floating Action Button at Bottom Right */}
      <div className="chat-fab-container">
        <button
          className="chat-fab"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-label={
            open
              ? isMr
                ? 'बंद करा — Explore Pune सहाय्यक'
                : 'Close — Explore Pune Assistant'
              : isMr
              ? 'पुणे AI मार्गदर्शक — Explore Pune सहाय्यक'
              : 'Ask Pune AI — Explore Pune Assistant'
          }
        >
          <div className="chat-fab-pulse" />
          <BrandLogo size={24} withBadge alt="Explore Pune AI" />
          <span style={{ fontSize: 13.5, fontWeight: 700 }}>
            {open ? (isMr ? 'बंद करा' : 'Close') : isMr ? 'पुणे AI मार्गदर्शक' : 'Ask Pune AI'}
          </span>
        </button>
      </div>

      {/* Backdrop overlay for mobile & tablet focus */}
      {open && (
        <div
          className="chat-backdrop"
          onClick={() => setOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Interactive Chat Panel Shell */}
      {open && (
        <section
          className={`chat-panel ${isExpanded ? 'expanded' : ''} ${sidebarOpen ? 'with-sidebar' : ''}`}
          style={
            mobileKeyboardHeight > 0
              ? {
                  height: `calc(100dvh - ${mobileKeyboardHeight}px)`,
                  maxHeight: `calc(100dvh - ${mobileKeyboardHeight}px)`,
                }
              : undefined
          }
          aria-label="Explore Pune Travel Assistant"
          role="dialog"
          aria-modal="true"
        >
          {/* Header */}
          <div className="chat-panel-header">
            <div className="chat-mobile-drag-handle" onClick={() => setOpen(false)} aria-label="Close sheet" />
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, width: '100%', minWidth: 0 }}>
              <button
                type="button"
                onClick={() => setSidebarOpen((prev) => !prev)}
                className="chat-header-action-btn"
                title={isMr ? 'चॅट इतिहास' : 'Chat history'}
                aria-label={isMr ? 'चॅट इतिहास उघडा' : 'Toggle chat history'}
                aria-expanded={sidebarOpen}
              >
                <PanelLeft size={15} />
              </button>

              <BrandLogo size={32} withBadge alt="Explore Pune Assistant" />

              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 14,
                    fontWeight: 800,
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 6,
                  }}
                >
                  <span>{isMr ? 'Explore Pune AI' : 'Explore Pune Assistant'}</span>
                  <span className="chat-gemini-shimmer">
                    ⚡ Smart Concierge
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                      fontSize: 9.5,
                      color: '#a7f3d0',
                      fontWeight: 600,
                    }}
                  >
                    <span
                      style={{
                        width: 5,
                        height: 5,
                        borderRadius: '50%',
                        background: '#34d399',
                        boxShadow: '0 0 5px #34d399',
                      }}
                    />
                    Live Guide
                  </span>

                  <button
                    type="button"
                    onClick={() => setIsLocationModalOpen(true)}
                    className="chat-locality-btn"
                    title={isMr ? 'पुणे परिसर निवडा किंवा बदला' : 'Choose or change Pune locality'}
                  >
                    <span>📍</span>
                    <span>
                      {savedLoc
                        ? isMr
                          ? savedLoc.nameMr
                          : savedLoc.nameEn
                        : isMr
                        ? 'परिसर निवडा'
                        : 'Choose Area'}
                    </span>
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
                <button
                  type="button"
                  onClick={handleNewChat}
                  title={isMr ? 'नवीन चॅट सुरू करा' : 'Start a new conversation'}
                  className="chat-header-action-btn"
                >
                  <span>+</span>
                  <span className="hide-on-mobile">{isMr ? 'नवीन' : 'New'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsExpanded(!isExpanded)}
                  title={isExpanded ? 'Minimize' : 'Expand'}
                  className="chat-header-action-btn chat-expand-btn hide-on-mobile"
                  aria-label={isExpanded ? 'Minimize chat' : 'Expand chat'}
                >
                  {isExpanded ? '❐' : '⛶'}
                </button>

                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="chat-header-close-btn"
                  aria-label="Close Explore Pune Assistant"
                >
                  ✕
                </button>
              </div>
            </div>
          </div>

          {/* Body: Collapsible History Sidebar + Main Conversation */}
          <div className="chat-panel-body">
            <ChatSidebar
              isOpen={sidebarOpen}
              isMr={isMr}
              sessions={sessions}
              activeSessionId={activeSession?.id || ''}
              onSelectSession={handleSelectSession}
              onNewChat={handleNewChat}
              onRenameSession={handleRenameSession}
              onDeleteSession={handleDeleteSession}
              onCloseMobile={() => setSidebarOpen(false)}
            />

            <div className="chat-main-column">
              {/* Error Banner with Retry */}
              {errorBanner && (
                <div className="chat-error-banner" role="alert">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                    <AlertCircle size={15} style={{ flexShrink: 0 }} />
                    <span style={{ fontSize: 12.5, lineHeight: 1.35 }}>{errorBanner.message}</span>
                  </div>
                  <button
                    type="button"
                    className="chat-error-retry-btn"
                    onClick={() => {
                      const retryQ = errorBanner.retryText;
                      setErrorBanner(null);
                      send(retryQ);
                    }}
                  >
                    <RotateCcw size={12} />
                    <span>{isMr ? 'पुन्हा प्रयत्न' : 'Retry'}</span>
                  </button>
                </div>
              )}

              {/* Messages Log */}
              <div
                ref={chatLogRef}
                className="chat-log"
                onScroll={handleChatLogScroll}
                aria-live="polite"
              >
                {/* Empty State with Friendly Persona + Capability Pills + 2-Col Starter Grid */}
                {messages.length === 0 && (
                  <div className="chat-empty-state">
                    <div className="chat-empty-hero">
                      <div className="chat-welcome-emblem">
                        <BrandLogo size={32} withBadge alt="Explore Pune Mitra" />
                      </div>
                      <h3>
                        {isMr
                          ? 'नमस्कार! मी तुमचा पुणे दर्शन मित्र आहे'
                          : 'Namaskar! Your Friendly Pune Guide'}
                      </h3>
                      <p>
                        {isMr
                          ? 'किल्ले, वाडे, मंदिरे, मेट्रो व बस वेळापत्रक आणि वैयक्तिक सहल नियोजनासाठी विचारा.'
                          : 'Ask in English, मराठी, Hindi, or Hinglish for verified timings, fees, transit, and custom plans.'}
                      </p>

                      <div className="chat-welcome-badges">
                        <span className="chat-welcome-pill">✓ 106+ Verified Places</span>
                        <span className="chat-welcome-pill">🚌 PMPML &amp; Metro</span>
                        <span className="chat-welcome-pill">🗺️ 3D Atlas</span>
                        <span className="chat-welcome-pill">🚨 112 Safety</span>
                      </div>

                      {currentPlaceContext && (
                        <button
                          type="button"
                          className="chat-context-pill"
                          onClick={() =>
                            send(
                              isMr
                                ? `${currentPlaceContext.name_mr || currentPlaceContext.name} बद्दल संपूर्ण माहिती सांगा.`
                                : `Tell me everything about ${currentPlaceContext.name} including timings, fees, and how to reach.`
                            )
                          }
                        >
                          <span>📍</span>
                          <span>
                            {isMr
                              ? `${currentPlaceContext.name_mr || currentPlaceContext.name} बद्दल विचारा`
                              : `Ask about ${currentPlaceContext.name}`}
                          </span>
                        </button>
                      )}
                    </div>

                    <div className="chat-quick-starters">
                      {starterPrompts.map((item, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => {
                            if ('action' in item && item.action === 'near_me') {
                              handleNearMeClick();
                            } else if ('q' in item && item.q) {
                              send(item.q);
                            }
                          }}
                          className="chat-starter-btn"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Message List */}
                {messages.map((m) => {
                  const isLastUser = m.role === 'me' && m.id === lastUserMsgId;
                  const isLastBot = m.role === 'bot' && m.id === lastBotMsgId;

                  return (
                    <div key={m.id} className="chat-msg-row">
                      {editingMsgId === m.id ? (
                        <div className="chat-edit-box">
                          <textarea
                            value={editingText}
                            onChange={(e) => setEditingText(e.target.value)}
                            className="chat-edit-textarea"
                            rows={2}
                            autoFocus
                          />
                          <div className="chat-edit-actions">
                            <button
                              type="button"
                              className="btn outline"
                              style={{ padding: '4px 10px', fontSize: 12 }}
                              onClick={() => setEditingMsgId(null)}
                            >
                              {isMr ? 'रद्द करा' : 'Cancel'}
                            </button>
                            <button
                              type="button"
                              className="btn"
                              style={{ padding: '4px 12px', fontSize: 12 }}
                              onClick={() => handleSaveEdit(m.id)}
                            >
                              {isMr ? 'जतन करा आणि पाठवा' : 'Save & Send'}
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className={`msg ${m.role}`}>
                          {m.role === 'bot' ? (
                            m.text ? (
                              <ChatMarkdown content={m.text} />
                            ) : m.isStreaming ? (
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                <span style={{ fontSize: 12.5, color: 'var(--muted)' }}>
                                  {isMr ? 'उत्तर तयार होत आहे...' : 'Thinking...'}
                                </span>
                                <div className="chat-typing-dots">
                                  <span />
                                  <span />
                                  <span />
                                </div>
                              </div>
                            ) : null
                          ) : (
                            <span>{m.text}</span>
                          )}

                          {m.isGemini && !m.isStreaming && (
                            <div className="chat-model-badge">
                              <span>✨</span>
                              <span>{m.model || 'Gemini'} • Explore Pune AI</span>
                            </div>
                          )}
                        </div>
                      )}

                      {/* Edit button on last user message */}
                      {isLastUser && !busy && editingMsgId !== m.id && (
                        <div className="msg-actions" style={{ justifyContent: 'flex-end' }}>
                          <button
                            type="button"
                            className="msg-action-btn"
                            onClick={() => {
                              setEditingMsgId(m.id);
                              setEditingText(m.text);
                            }}
                            title={isMr ? 'संदेश संपादित करा' : 'Edit message'}
                          >
                            <Pencil size={11} />
                            <span>{isMr ? 'संपादित करा' : 'Edit'}</span>
                          </button>
                        </div>
                      )}

                      {/* Emergency Helplines Card */}
                      {m.isEmergency && (
                        <EmergencyCard
                          isMr={isMr}
                          title={m.emergencyData?.title}
                          message={m.emergencyData?.message}
                        />
                      )}

                      {/* Trip Planning Card */}
                      {m.planPayload && (
                        <div className="chat-plan-card">
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <strong style={{ color: '#065f46', fontSize: 13.5, display: 'flex', alignItems: 'center', gap: 6 }}>
                              <span>🗺️</span> {m.planPayload.title}
                            </strong>
                            <span style={{ fontSize: 11, background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: 999, fontWeight: 700 }}>
                              {m.planPayload.hours} {isMr ? 'तास' : 'Hours'}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="chat-plan-btn"
                            onClick={() => handleOpenInTripPlanner(m.planPayload!)}
                          >
                            <span>🗺️</span>
                            <span>{isMr ? 'हा मार्ग सहल नियोजकात उघडा →' : 'Plan this trip →'}</span>
                          </button>
                        </div>
                      )}

                      {/* Inline Place Cards */}
                      {m.places && m.places.length > 0 && (
                        <div className="chat-places-grid">
                          {m.places.map((p) => (
                            <ChatPlaceCard
                              key={p.id || p.slug}
                              place={p}
                              isMr={isMr}
                              onNavigate={() => setOpen(false)}
                            />
                          ))}
                        </div>
                      )}

                      {/* Structured Public Transit Route Card */}
                      {m.transit && (
                        <div className="chat-transit-card">
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                            <strong style={{ color: '#065f46', fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
                              <Train size={14} />
                              <span>{isMr ? 'सार्वजनिक वाहतूक मार्ग' : 'Public Transit Route'}</span>
                            </strong>
                            <span
                              style={{
                                background: '#dcfce7',
                                color: '#15803d',
                                fontWeight: 700,
                                fontSize: 11,
                                padding: '2px 8px',
                                borderRadius: '999px',
                              }}
                            >
                              ~₹{m.transit.estimatedCostInr} • ~{m.transit.estimatedMinutes} min
                            </span>
                          </div>

                          {m.transit.nearestMetro && (
                            <div style={{ background: 'var(--card)', color: 'var(--ink)', border: '1px solid var(--primary-border)', borderRadius: 8, padding: '8px 10px', fontSize: 12 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                                <span style={{ background: m.transit.nearestMetro.lineColor || '#7c3aed', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                                  Metro
                                </span>
                                <strong style={{ color: 'var(--ink)' }}>
                                  {isMr ? m.transit.nearestMetro.stationNameMr : m.transit.nearestMetro.stationNameEn}
                                </strong>
                              </div>
                              <div style={{ color: 'var(--muted)', fontSize: 11 }}>
                                🚶 {m.transit.nearestMetro.distanceKm} km (~{m.transit.nearestMetro.walkingMinutes} {isMr ? 'मिनिटे पायी' : 'min walk'})
                              </div>
                            </div>
                          )}

                          {m.transit.nearestBus && (
                            <div style={{ background: 'var(--card)', color: 'var(--ink)', border: '1px solid var(--primary-border)', borderRadius: 8, padding: '8px 10px', fontSize: 12 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
                                <span style={{ background: '#f97316', color: '#fff', fontSize: 10, fontWeight: 700, padding: '1px 6px', borderRadius: 4 }}>
                                  PMPML
                                </span>
                                <strong style={{ color: 'var(--ink)' }}>
                                  {isMr ? m.transit.nearestBus.stopNameMr : m.transit.nearestBus.stopNameEn}
                                </strong>
                              </div>
                              <div style={{ color: 'var(--muted)', fontSize: 11 }}>
                                🚌 {isMr ? 'बस क्र.:' : 'Routes:'}{' '}
                                <strong style={{ color: 'var(--ink)' }}>{m.transit.nearestBus.routeNumbers.join(', ')}</strong>
                              </div>
                            </div>
                          )}

                          <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap' }}>
                            <a
                              href="https://wa.me/919420101990?text=Hi"
                              target="_blank"
                              rel="noreferrer"
                              className="btn"
                              style={{
                                background: '#25D366',
                                color: '#ffffff',
                                fontSize: 11,
                                padding: '5px 10px',
                                borderRadius: 6,
                                textDecoration: 'none',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                fontWeight: 700,
                              }}
                            >
                              <Ticket size={13} />
                              <span>{t('chat.metroWhatsApp')}</span>
                            </a>

                            <Link
                              href="/planner"
                              onClick={() => setOpen(false)}
                              className="btn outline"
                              style={{ fontSize: 11, padding: '5px 10px', borderRadius: 6, display: 'inline-flex', alignItems: 'center', gap: 4 }}
                            >
                              <Compass size={12} />
                              <span>{isMr ? 'सहल नियोजन' : 'Trip Planner'}</span>
                            </Link>
                          </div>
                        </div>
                      )}

                      {/* Message Actions (Listen, Copy, Regenerate, Feedback) */}
                      {m.role === 'bot' && !m.isError && !m.isStreaming && m.text && (
                        <div className="msg-actions">
                          <button
                            type="button"
                            className="msg-action-btn"
                            onClick={() => handleSpeak(m.id, m.text)}
                            title={isMr ? (speakingId === m.id ? 'आवाज थांबवा' : 'ऐका') : (speakingId === m.id ? 'Stop audio' : 'Listen aloud')}
                            style={{
                              color: speakingId === m.id ? '#c2410c' : 'var(--muted)',
                              fontWeight: speakingId === m.id ? 700 : 400,
                            }}
                          >
                            <Volume2 size={12} />
                            <span>{speakingId === m.id ? (isMr ? 'थांबवा' : 'Stop') : (isMr ? 'ऐका' : 'Listen')}</span>
                          </button>

                          <button
                            type="button"
                            className="msg-action-btn"
                            onClick={() => handleCopy(m.id, m.text)}
                            title={t('chat.copyAnswer')}
                          >
                            {copiedId === m.id ? <Check size={12} /> : <Copy size={12} />}
                            <span>{copiedId === m.id ? t('chat.copied') : t('chat.copyAnswer')}</span>
                          </button>

                          {isLastBot && !busy && (
                            <button
                              type="button"
                              className="msg-action-btn"
                              onClick={handleRegenerate}
                              title={isMr ? 'पुन्हा उत्तर तयार करा' : 'Regenerate response'}
                            >
                              <RefreshCw size={11} />
                              <span>{isMr ? 'पुन्हा' : 'Regenerate'}</span>
                            </button>
                          )}

                          <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: 'auto' }}>
                            <button
                              type="button"
                              className="msg-action-btn"
                              onClick={() => handleFeedback(m, 'up')}
                              style={{
                                color: feedback[m.id] === 'up' ? 'var(--primary)' : 'var(--muted)',
                                fontWeight: feedback[m.id] === 'up' ? 700 : 400,
                              }}
                              title={t('chat.helpful')}
                              aria-label={t('chat.helpful')}
                            >
                              <ThumbsUp size={12} />
                            </button>
                            <button
                              type="button"
                              className="msg-action-btn"
                              onClick={() => handleFeedback(m, 'down')}
                              style={{
                                color: feedback[m.id] === 'down' ? '#dc2626' : 'var(--muted)',
                                fontWeight: feedback[m.id] === 'down' ? 700 : 400,
                              }}
                              title={t('chat.unhelpful')}
                              aria-label={t('chat.unhelpful')}
                            >
                              <ThumbsDown size={12} />
                            </button>
                          </div>
                        </div>
                      )}

                      {/* 2-3 Context-Aware Follow-Up Chips */}
                      {m.suggestions &&
                        m.suggestions.length > 0 &&
                        m.id === messages[messages.length - 1]?.id &&
                        !busy && (
                          <div className="chat-followup-chips">
                            {m.suggestions.slice(0, 3).map((s) => (
                              <button
                                key={s}
                                type="button"
                                onClick={() => send(s)}
                                className="chat-starter-btn"
                                style={{ fontSize: 11.5, padding: '6px 11px' }}
                              >
                                💡 {s}
                              </button>
                            ))}
                          </div>
                        )}
                    </div>
                  );
                })}

                <div ref={endRef} />
              </div>

              {/* Floating 'Scroll to bottom' button when scrolled up */}
              {showScrollBottom && (
                <button
                  type="button"
                  className="chat-new-msg-pill"
                  onClick={() => {
                    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
                    setShowScrollBottom(false);
                    setIsNearBottom(true);
                  }}
                  aria-label={isMr ? 'तळाशी जा' : 'Scroll to bottom'}
                >
                  <ArrowDown size={13} />
                  <span>{isMr ? 'तळाशी जा' : 'Scroll to bottom'}</span>
                </button>
              )}

              {/* Input Form */}
              <form
                className="chat-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  send(input);
                }}
              >
                <button
                  type="button"
                  onClick={handleNearMeClick}
                  className="chat-loc-btn"
                  title={isMr ? 'माझ्या परिसराजवळील ठिकाणे' : 'Find places near my area'}
                  aria-label={isMr ? 'माझ्या परिसराजवळील ठिकाणे' : 'Find places near my area'}
                >
                  📍
                </button>

                {speechSupported && (
                  <div className="chat-voice-wrap">
                    <button
                      type="button"
                      onClick={toggleVoiceInput}
                      className={`chat-voice-btn ${listening ? 'listening' : ''}`}
                      title={
                        listening
                          ? isMr
                            ? 'ऐकणे थांबवा'
                            : 'Stop listening'
                          : isMr
                          ? `आवाजाने विचारा (${speechLang})`
                          : `Voice input (${speechLang})`
                      }
                      aria-label={isMr ? 'आवाज इनपुट' : 'Voice input'}
                    >
                      {listening ? <MicOff size={15} /> : <Mic size={15} />}
                    </button>
                    <select
                      value={speechLang}
                      onChange={(e) => setSpeechLang(e.target.value as SpeechLang)}
                      className="chat-voice-lang"
                      aria-label="Voice language"
                    >
                      <option value="en-IN">EN</option>
                      <option value="mr-IN">MR</option>
                      <option value="hi-IN">HI</option>
                    </select>
                  </div>
                )}

                <textarea
                  ref={inputRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      send(input);
                    }
                  }}
                  rows={1}
                  maxLength={1000}
                  placeholder={
                    isMr
                      ? 'पुण्यातील ठिकाण, किल्ले, मेट्रो, वेळ किंवा सहलीबद्दल विचारा...'
                      : 'Ask about Pune places, forts, metro, timings, or itineraries...'
                  }
                  aria-label={isMr ? 'तुमचा प्रश्न' : 'Your question'}
                  className="chat-input-field"
                />

                {busy ? (
                  <button
                    type="button"
                    onClick={stopStreaming}
                    className="chat-send-btn chat-stop-btn"
                    aria-label={isMr ? 'थांबवा' : 'Stop generating'}
                    title={isMr ? 'थांबवा' : 'Stop generating'}
                  >
                    <Square size={13} fill="currentColor" />
                    <span className="chat-send-label">{isMr ? 'थांबवा' : 'Stop'}</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="chat-send-btn"
                    disabled={!input.trim()}
                    aria-label={isMr ? 'विचारा' : 'Send'}
                  >
                    <span className="chat-send-label">{isMr ? 'विचारा' : 'Send'}</span>
                    <Send size={13} className="chat-send-icon" />
                  </button>
                )}
              </form>
              <div className="chat-composer-hint">
                {isMr
                  ? 'पाठवण्यासाठी Enter दाबा • नवीन ओळीसाठी Shift+Enter'
                  : 'Enter to send • Shift+Enter for new line • Supports EN / मराठी / हिं'}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Pune Locality Picker Modal */}
      <LocationPickerModal
        isOpen={isLocationModalOpen}
        onClose={() => setIsLocationModalOpen(false)}
        onLocationSelected={(loc) => {
          setSavedLoc(loc);
          setUserLocation({ lat: loc.lat, lng: loc.lng });
          send(
            isMr
              ? `${loc.nameMr} परिसरावरून सर्वात जवळची पुणे पर्यटन स्थळे कोणती आहेत?`
              : `What attractions are closest to my neighborhood (${loc.nameEn})?`,
            { lat: loc.lat, lng: loc.lng }
          );
        }}
      />
    </>
  );
}
