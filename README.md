# SusuCircle frontend

Responsive React + TypeScript web app for SusuCircle, the shared activity
record for rotating savings groups. Members can use optional Paystack hosted
checkout for contributions; payouts remain manually arranged and recorded.

## Stack

- React 19 and TypeScript
- Vite 6 for local development and production builds
- Lucide React icons
- SusuCircle REST API (Express); no mock or seeded production data
- CSS custom properties and responsive CSS (no UI framework)

## Setup

Requirements: Node.js 22+ and npm.

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Set `VITE_API_URL` in `.env` to the backend API base URL, including `/api`.
The default is `http://localhost:4000/api`. Configure the backend's
`CORS_ORIGINS` to include the Vite origin (`http://localhost:5173`).
Start the backend and its MongoDB replica set separately.

## Screens and workflows

- **Welcome / splash** — photographic introduction and links to sign in or
  create an account.
- **Sign in / create account** — validation, loading and API error feedback.
- **Forgot / reset password** — account-enumeration-safe reset request and
  one-time password reset flow through the backend email outbox.
- **Overview** — live contribution totals, active-circle summaries, per-round
  progress, a filterable savings-history chart, upcoming persisted due dates,
  recent recorded activity, and create/join actions.
- **My Circles / create / join** — searchable live circle list, circle creation
  and invite-code joining.
- **Circle overview** — current round, progress, next recipient, payout
  amount, invite code and recent payouts.
- **Contributions** — round selector, payment status, admin record/update/
  delete actions, pending dues and hosted checkout for the signed-in member.
- **Payout history** — recipient, round, amount and payout date.
- **Members / add members** — payout order and admin-only controls; admins
  share invite codes rather than importing or adding contacts.
- **Manage circle** — edit details, archive, or delete (subject to API rules).
- **Transactions / notifications** — live transaction records and a
  persistent inbox with unread state, mark-read actions and due reminders.
- **Settings / Help & Support / Payment Methods** — account links, searchable
  FAQs, support-ticket submissions and payment-provider availability.
- **Account settings / profile** — edit name/email, change password, upload or
  remove a profile photo, and sign out from the current device.
- **Success / error states** — reusable result screens plus inline API errors.

Routes use the URL hash so static hosting works without server-side route
rewrites: `#/`, `#/login`, `#/register`, `#/forgot-password`,
`#/reset-password?token=...`, `#/payment-return?reference=...`, `#/dashboard`,
`#/circles`, `#/circles/new`, `#/circles/join`, `#/circle/:id`,
`#/circle/:id/invite`, `#/transactions`, `#/notifications`, `#/settings`,
`#/help`, `#/payment-methods`, `#/profile`, `#/success/:circleId`, and `#/error`.
Responsive layouts include a compact mobile navigation and mobile-friendly
dialogs. Form controls are keyboard accessible and include labels; reduced
motion preferences are respected.

The dashboard derives its totals, chart and activity feed from authenticated
circle, contribution and payout API responses. Contribution totals reflect the
signed-in member; round progress reflects all members in that circle. Round due
dates are persisted by the backend and displayed in the Africa/Accra timezone.
Notifications are database-backed, with read/unread state. Email, password
recovery and support-ticket delivery require server-side Resend configuration;
Paystack checkout requires a server-side key and configured return URL. The
frontend reports unavailable integrations rather than showing false success.

**Money-flow note:** Paystack charges settle to the merchant account configured
for the service. SusuCircle does not automatically transfer money to a circle
member; payouts remain manually coordinated and recorded. Illustrative
community photographs are bundled locally and do not represent actual
members. Profile photos are uploaded by the account owner and saved by the
authenticated backend.

## Structure

```text
frontend/
  index.html
  public/
    images/         bundled community photography
  src/
    api.ts          typed REST client, API errors and shared data types
    main.tsx        app shell, screens, reusable UI and user workflows
    styles.css      design tokens, responsive layouts and component styles
    vite-env.d.ts   Vite environment type declarations
  package.json
  tsconfig.json
  vite.config.ts
```

The API client sends the session token from `sessionStorage` as a bearer token.
It clears the token and returns to sign in on an authenticated 401 response.
Signing out clears the current device's token immediately and requests
server-side revocation of active sessions; if that request fails, the user is
told that only local sign-out could be confirmed.
Money is converted between GHS and integer pesewas at the circle form boundary.
Permissions are presentation hints only; the backend remains authoritative.

## Quality checks

```powershell
npm run typecheck
npm run build
```

There are no frontend unit or browser automation tests yet. Before deployment,
run the backend tests and manually verify auth, circle creation/joining,
contribution recording, payout completion, profile updates and mobile layouts
against a configured backend.

## Production deployment

```powershell
npm run build
```

Publish `dist/` to a static host. Set `VITE_API_URL` at build time to the
deployed backend's `/api` URL, and add the deployed frontend origin to the
backend's `CORS_ORIGINS`. Never put backend secrets in frontend environment
variables. HTTPS is required in production.

## GitHub status

The frontend is part of the existing repository. Branching, commits, pushes
and pull requests depend on the repository's configured remote and credentials.
