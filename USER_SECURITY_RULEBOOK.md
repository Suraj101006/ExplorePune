# Explore Pune — User & Security Rule Book

This rule book defines what every visitor, newly registered user, signed-in member, and staff member can and cannot do on **Explore Pune**, and documents how each rule is enforced across the frontend, API routes, Edge middleware, and Cloud Firestore Security Rules.

---

## 1. Visitor / Guest Rules (Not Signed In)

### Allowed Without Signing In
- **Public Discovery**: Browse all 106 curated Pune destinations, heritage guides, live destination status & trusted news advisories (`/places/[slug]`), weather, PMPML transit routes, directions, interactive maps, `/destinations`, `/experience`, `/about`, `/privacy`, `/terms`, `/cookies`, and `/help/website-guide`.
- **Published Community Content**: Read `published` reviews, `published` blogs, public contributor profiles, and milestone badge definitions.
- **Anonymous Feedback**: Submit destination or site feedback (subject to payload validation: `message` 5–5,000 chars, `rating` 1–5, `reviewed` cannot be set to `true`).
- **Local-Only Trial State**: Temporary UI preferences (language `en`/`mr`, theme, cookie consent, guest preview state in `localStorage`) stay strictly on the user's device and are never synced to cloud Firestore.

### Restricted for Guests (Enforced by UI + Firestore + API)
- **Cloud Account Features Locked**: Accessing `/account`, `/admin`, `/blogs/new`, posting/reporting in Community, or syncing cloud Journey/Favorites/Visits triggers `GuestLockModal` or a sign-in gate redirecting to `/login`.
- **No Direct Cloud Writes**: Unauthenticated users cannot create, update, or delete records in `profiles`, `favorites`, `visits`, `reviews`, `blogs`, `reports`, `user_milestones`, `place_import_staging`, or `mail`.
- **API & Abuse Protection**: All API routes enforce per-IP sliding-window rate limits (`lib/rateLimit.ts`) and Edge CORS origin checks (`middleware.ts`).

---

## 2. Account Creation Rules (Sign Up — `/login?mode=register` / `/signup`)

### Supported Registration Methods
1. **Email + Password + 6-Digit Email OTP Verification**:
   - User enters Full Name, valid Email, Password (strength evaluated against `>= 8` chars, uppercase, lowercase, number/symbol), and **must accept Privacy Policy & Terms** (`agreePolicy`).
   - Clicking Create Account calls `POST /api/v1/auth/send-code` to issue a 6-digit HMAC-signed OTP (`10-minute` TTL, `15-minute` `HttpOnly` cookie `ep_otp_token` + token fallback).
   - User verifies the 6-digit code via `POST /api/v1/auth/verify-code` before Firebase Auth user creation completes.
2. **Google OAuth (`GoogleAuthProvider`)**:
   - Authenticates via Firebase popup (`signInWithPopup`) and creates/loads `profiles/{uid}`.
3. **Mobile Number SMS OTP**:
   - Protected by Firebase `RecaptchaVerifier` and `signInWithPhoneNumber` with country-code validation (default `+91`).

### Account Creation Security Rules
- **No Self-Assigned Admin/Moderator Role**: On `profiles/{userId}` creation, Firestore rules enforce that `role` is either omitted or strictly `'member'`. Attempting to pass `role: 'admin'` or `role: 'moderator'` is rejected by Firestore.
- **OTP Anti-Abuse Limits**:
  - Per-email cap: max **4 codes per 10 minutes** (`checkSendRateLimit` in `lib/authOtpService.ts`).
  - Per-IP cap on `/api/v1/auth/send-code`: max **10 requests per 10 minutes**.
  - Per-IP cap on `/api/v1/auth/verify-code`: max **10 attempts per 10 minutes** to prevent 6-digit brute-force attacks.
- **Constant-Time Verification**: Stateless HMAC tokens are compared using `crypto.timingSafeEqual`.

---

## 3. Signed-In Member Rules

### Session & Persistence Rules
- **Remember Me Control**: Sign-in honors `rememberMe` (`browserLocalPersistence` when checked, `browserSessionPersistence` for tab-scoped sessions when unchecked).
- **Automatic State Sync**: `useAuth()` (`lib/useAuth.ts`) listens to `onAuthStateChanged` and resolves the user's `role` (`member`, `moderator`, or `admin`) from `profiles/{uid}`.

### Allowed Member Actions & Ownership Isolation
- **Own Profile (`profiles/{uid}`)**: Members may read public profiles and update/delete only their own profile, **except** they cannot modify their `role` field (`!affectedKeys().hasAny(['role'])`).
- **Personal Travel Data (`favorites`, `visits`, `user_milestones`)**:
  - Strictly scoped to `request.auth.uid`: members can only read, create, update, and delete their own records.
  - On updates, `user_id` is immutable (`isOwnerFieldUnchanged('user_id')`), preventing ownership transfer or overwriting another user's records.
- **Reviews & Blogs (`reviews`, `blogs`)**:
  - Members can create reviews (`user_id == request.auth.uid`) and blogs (`author_id == request.auth.uid`) only in non-published moderation state (`status != 'published'`).
  - Members **cannot** self-publish (`status == 'published'`) or reassign `user_id` / `author_id` on update.
- **Safety & Reporting (`reports`)**:
  - Authenticated members can submit content/safety reports (`reporter_id == request.auth.uid`, initial `status == 'open'`, `reason` bounded to 1–1,000 chars) and block abusive users locally (`lib/userSafety.ts`).
  - Members cannot read, modify, or delete other users' reports.

---

## 4. Account Management & Deletion Rules (`/account`)

- **Profile & Security Controls**: Signed-in users can update display name, avatar, password (`updatePassword`), cookie preferences, and blocked-user lists.
- **Right to Erasure (`POST /api/v1/account/delete`)**:
  - Rate-limited to **5 deletion attempts per hour per IP**.
  - Requires a valid Firebase ID token (`Authorization: Bearer <idToken>`), verified server-side via `adminAuth.verifyIdToken(token)`.
  - Atomically batch-deletes the user's data across `profiles`, `favorites`, `visits`, `reviews`, `blogs`, `user_milestones`, and `reports`, then deletes the Firebase Auth user (`adminAuth.deleteUser(uid)`).

---

## 5. Staff, Moderator & Admin Rules (`/admin`)

- **Role Verification**: Access requires `role === 'admin' || role === 'moderator'` (`isStaff` in `useAuth()` and `isStaff()` in `firestore.rules`). Non-staff users are blocked at both UI and Firestore levels.
- **Moderation Powers**: Staff can review, approve (`status: 'published'`), or reject `reviews`, `blogs`, `reports`, and `feedbacks`, and manage `places`, `place_categories`, `milestones`, `place_import_staging`, and `mail`.
- **Admin-Only Powers**: Only `admin` accounts can modify another user's `role` in `profiles/{uid}` or access admin-only tabs (`places`, `staging`, `milestones`, `stats`).

---

## 6. Site-Wide Security Controls & Audit Verification

### Edge Middleware & HTTP Security (`middleware.ts` & `vercel.json`)
- **Sensitive Path Blocking**: Blocks probes to `.env`, `.git`, `.sql`, `.bak`, `.key`, `.pem`, `.log`, `.sqlite`, `.db`, `scripts/`, and `data/*.json` with HTTP `404`.
- **Strict API CORS / Origin Check**: Rejects cross-origin `POST`/`PUT`/`DELETE`/`PATCH` and `OPTIONS` requests from untrusted origins with HTTP `403`.
- **Security Headers**: Enforces `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`, `Cross-Origin-Resource-Policy: same-origin`, `object-src 'none'`, and `Content-Security-Policy`.

### Security Hardening Applied During This Audit
1. **Closed `/mail/{mailId}` Open Write in `firestore.rules`**: Changed `allow create: if true;` to `allow read, write: if isStaff();` so unauthenticated clients cannot inject documents into the Firestore mail queue.
2. **Closed `/blogs/{blogId}` Self-Publication Bypass in `firestore.rules`**: Restricted non-staff `create`/`update` so authors cannot set `status == 'published'` or reassign `author_id`.
3. **Closed `user_milestones/{docId}` Cross-User Overwrite in `firestore.rules`**: Split `allow write` into explicit `create`, `update`, and `delete` with immutable `user_id`.
4. **Hardened `reviews`, `favorites`, `visits`, `reports`, `feedbacks`, and Default-Deny in `firestore.rules`**: Enforced immutable ownership fields, bounded report/feedback payloads, and explicit `match /{document=**} { allow read, write: if false; }` fallback (validated cleanly with `firebase_validate_security_rules`).
5. **Added IP Rate Limiting to Auth OTP Endpoints**: Added `isLimited` (10 req / 10 min per IP) to both `/api/v1/auth/send-code` and `/api/v1/auth/verify-code` to prevent OTP brute-forcing and email bombing.
6. **Added Media Signature Validation, AI Prompt-Injection Defense, App Check & Security Telemetry**: Added `lib/fileSecurity.ts`, `lib/securityLogger.ts`, `isPromptInjectionAttempt` in `/api/v1/chat`, optional Firebase App Check in `lib/firebase.ts`, and `.github/dependabot.yml` + `.github/workflows/security.yml`.

---

## 7. Core Engineering Security Rules (`SEC-001` – `SEC-012`) & Verification Matrix

| Rule ID | Mandatory Policy | Implemented Control |
| :--- | :--- | :--- |
| **SEC-001** | Security before production deployment | Release-blocking checks in `tests/security.test.ts`, `tests/authOtp.test.ts`, `tests/apiEndpointsAudit.test.ts`, `npm audit` |
| **SEC-002** | Never trust user input | Zod schemas across API routes, `escapeEmailHtml` in `lib/mail.ts`, `escapeHtml` in `LivePuneDistrictMap.tsx`, `validateImageFile` in `lib/fileSecurity.ts` |
| **SEC-003** | Never trust frontend-only validation | Server-side enforcement in `firestore.rules`, `app/api/v1/*`, and `middleware.ts` |
| **SEC-004** | Private operations require server-side authorization | `adminAuth.verifyIdToken` in `/api/v1/account/delete`, `CRON_SECRET` Bearer check in `/api/v1/cron/refresh-status`, `isStaff()` / `isOwner()` in `firestore.rules` |
| **SEC-005** | Deny access by default | Explicit `match /{document=**} { allow read, write: if false; }` in `firestore.rules` |
| **SEC-006** | Least privilege | Immutable `role`, `user_id`, `author_id` in `firestore.rules`; non-self-publishable `blogs`/`reviews` |
| **SEC-007** | Never expose secrets or private keys | `.env.local` gitignored; zero hardcoded keys in `lib/firebase.ts` and `lib/authOtpService.ts`; `scrubSensitiveOutput` in `/api/v1/chat` |
| **SEC-008** | Encrypt in transit & at rest | HTTPS + HSTS (`max-age=63072000; includeSubDomains; preload`) + Firebase/Firestore managed encryption |
| **SEC-009** | Log security events without exposing PII/secrets | `lib/securityLogger.ts` with automatic redaction of passwords, tokens, OTPs, and API keys |
| **SEC-010** | Test every security-sensitive feature | 58 Vitest suites / 607 tests passing |
| **SEC-011** | Security changes must not break existing features | Full 145-page `next build` and 607-test regression suite verified passing |
| **SEC-012** | Keep dev/staging/prod separate | Separate `.env.*` environments & Vercel environment-scoped variables |

