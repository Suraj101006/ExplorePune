'use client';

import { ShieldAlert, Phone } from 'lucide-react';

interface EmergencyCardProps {
  isMr: boolean;
  title?: string;
  message?: string;
}

export default function EmergencyCard({ isMr, title, message }: EmergencyCardProps) {
  const helplines = [
    {
      number: '112',
      label: isMr ? 'पोलीस / आपत्कालीन मदत' : 'Police & Emergency',
      color: '#dc2626',
    },
    {
      number: '108',
      label: isMr ? 'रुग्णवाहिका (Ambulance)' : 'Medical Ambulance',
      color: '#ea580c',
    },
    {
      number: '1926',
      label: isMr ? 'वन विभाग हेल्पलाइन' : 'Forest Helpline',
      color: '#15803d',
    },
  ];

  return (
    <div className="chat-emergency-card" role="alert">
      <div className="chat-emergency-header">
        <ShieldAlert size={16} />
        <span>
          {title || (isMr ? 'पुणे आपत्कालीन हेल्पलाइन' : 'Pune Emergency Helplines')}
        </span>
      </div>
      {message && <p className="chat-emergency-desc">{message}</p>}
      <div className="chat-emergency-grid">
        {helplines.map((h) => (
          <a
            key={h.number}
            href={`tel:${h.number}`}
            className="chat-emergency-item"
            style={{ borderColor: `${h.color}33` }}
          >
            <span className="chat-emergency-num" style={{ color: h.color }}>
              <Phone size={12} />
              {h.number}
            </span>
            <span className="chat-emergency-label">{h.label}</span>
          </a>
        ))}
      </div>
    </div>
  );
}
