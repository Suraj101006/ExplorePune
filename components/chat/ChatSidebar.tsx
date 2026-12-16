'use client';

import { useState } from 'react';
import { MessageSquarePlus, Pencil, Trash2, Check, X, MessageSquare } from 'lucide-react';
import type { ChatSession } from './types';

interface ChatSidebarProps {
  isOpen: boolean;
  isMr: boolean;
  sessions: ChatSession[];
  activeSessionId: string;
  onSelectSession: (id: string) => void;
  onNewChat: () => void;
  onRenameSession: (id: string, title: string) => void;
  onDeleteSession: (id: string) => void;
  onCloseMobile: () => void;
}

export default function ChatSidebar({
  isOpen,
  isMr,
  sessions,
  activeSessionId,
  onSelectSession,
  onNewChat,
  onRenameSession,
  onDeleteSession,
  onCloseMobile,
}: ChatSidebarProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftTitle, setDraftTitle] = useState('');

  if (!isOpen) return null;

  const startRename = (s: ChatSession, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(s.id);
    setDraftTitle(s.title);
  };

  const commitRename = (id: string) => {
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onRenameSession(id, trimmed);
    }
    setEditingId(null);
  };

  return (
    <aside
      className="chat-sidebar"
      aria-label={isMr ? 'चॅट इतिहास' : 'Chat history'}
    >
      <div className="chat-sidebar-top">
        <button
          type="button"
          className="chat-sidebar-new-btn"
          onClick={() => {
            onNewChat();
            onCloseMobile();
          }}
        >
          <MessageSquarePlus size={15} />
          <span>{isMr ? 'नवीन चॅट' : 'New Chat'}</span>
        </button>
        <button
          type="button"
          className="chat-sidebar-close-mobile"
          onClick={onCloseMobile}
          aria-label={isMr ? 'इतिहास बंद करा' : 'Close sidebar'}
        >
          <X size={16} />
        </button>
      </div>

      <div className="chat-sidebar-list">
        {sessions.length === 0 ? (
          <div className="chat-sidebar-empty">
            {isMr ? 'अद्याप कोणतेही संभाषण नाही' : 'No conversations yet'}
          </div>
        ) : (
          sessions.map((s) => {
            const isActive = s.id === activeSessionId;
            const isEditing = editingId === s.id;

            return (
              <div
                key={s.id}
                className={`chat-sidebar-item ${isActive ? 'active' : ''}`}
                onClick={() => {
                  if (!isEditing) {
                    onSelectSession(s.id);
                    onCloseMobile();
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !isEditing) {
                    onSelectSession(s.id);
                    onCloseMobile();
                  }
                }}
              >
                <MessageSquare size={13} className="chat-sidebar-item-icon" />

                {isEditing ? (
                  <div
                    className="chat-sidebar-edit-wrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <input
                      type="text"
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitRename(s.id);
                        if (e.key === 'Escape') setEditingId(null);
                      }}
                      className="chat-sidebar-rename-input"
                      autoFocus
                      maxLength={60}
                    />
                    <button
                      type="button"
                      className="chat-sidebar-icon-btn"
                      onClick={() => commitRename(s.id)}
                      aria-label="Save title"
                    >
                      <Check size={13} />
                    </button>
                  </div>
                ) : (
                  <>
                    <span className="chat-sidebar-item-title">{s.title}</span>
                    <div
                      className="chat-sidebar-item-actions"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="chat-sidebar-icon-btn"
                        onClick={(e) => startRename(s, e)}
                        title={isMr ? 'नाव बदला' : 'Rename chat'}
                        aria-label={isMr ? 'नाव बदला' : 'Rename chat'}
                      >
                        <Pencil size={12} />
                      </button>
                      <button
                        type="button"
                        className="chat-sidebar-icon-btn danger"
                        onClick={() => onDeleteSession(s.id)}
                        title={isMr ? 'हटवा' : 'Delete chat'}
                        aria-label={isMr ? 'हटवा' : 'Delete chat'}
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
