/**
 * Structured Security Event Logger
 * Emits sanitized JSON telemetry for security-relevant events without ever logging
 * passwords, OTP codes, bearer tokens, private keys, or raw secrets.
 */

export type SecurityEventType =
  | 'AUTH_OTP_RATE_LIMITED'
  | 'AUTH_OTP_VERIFY_FAILED'
  | 'AUTH_OTP_REPLAY_BLOCKED'
  | 'ACCOUNT_DELETE_UNAUTHORIZED'
  | 'ACCOUNT_DELETED'
  | 'CRON_UNAUTHORIZED'
  | 'CHAT_PROMPT_INJECTION_BLOCKED'
  | 'RATE_LIMIT_EXCEEDED';

export type SecuritySeverity = 'info' | 'warn' | 'high';

const SENSITIVE_KEY_PATTERN = /(password|passwd|secret|token|apikey|api_key|authorization|private_key|otp|code)/i;

function sanitizeMetadata(meta?: Record<string, unknown>): Record<string, unknown> {
  if (!meta) return {};
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(meta)) {
    if (SENSITIVE_KEY_PATTERN.test(k)) {
      clean[k] = '[REDACTED]';
    } else if (typeof v === 'string') {
      clean[k] = v
        .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
        .replace(/AIzaSy[A-Za-z0-9_-]{20,}/g, '[REDACTED_KEY]')
        .slice(0, 200);
    } else if (typeof v === 'number' || typeof v === 'boolean' || v === null) {
      clean[k] = v;
    }
  }
  return clean;
}

export function logSecurityEvent(
  event: SecurityEventType,
  severity: SecuritySeverity,
  meta?: Record<string, unknown>
): void {
  const entry = {
    ts: new Date().toISOString(),
    channel: 'explore-pune-security',
    event,
    severity,
    ...sanitizeMetadata(meta),
  };

  if (severity === 'high') {
    console.error(JSON.stringify(entry));
  } else if (severity === 'warn') {
    console.warn(JSON.stringify(entry));
  } else if (process.env.NODE_ENV !== 'test') {
    console.info(JSON.stringify(entry));
  }
}
