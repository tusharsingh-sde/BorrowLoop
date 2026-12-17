# BorrowLoop

**Peer-to-peer resource sharing for campuses and residential communities.** Borrow a calculator, textbook or racket from someone in your hostel instead of buying one.

> **Build Context & Proof of Work**  
> BorrowLoop was built from a real-world problem statement assigned during an on-campus technical hiring sprint under a strict **2-hour AI-assisted build constraint**. Following the initial timeboxed sprint, the codebase underwent a full engineering review—adding atomic SQL concurrency locks, privacy guardrails, a 15-test security suite, and SAST/DAST/CVE remediation.

Listing items is the easy part. BorrowLoop focuses on what happens after: who gets the item, whether it was actually handed over, and what it costs to flake.

> **Status:** hackathon prototype, intended for local demo use. Read [Known limitations](#known-limitations) before deploying it anywhere.

**Contents:** [How it works](#how-it-works) · [Architecture](#architecture) · [Quick start](#quick-start) · [Configuration](#configuration) · [API](#api) · [Design decisions](#design-decisions) · [Security Audit & Verification](#security-audit--verification) · [Known limitations](#known-limitations) · [Roadmap](#roadmap)

---

## How it works

### Borrow lifecycle

```mermaid
stateDiagram-v2
    [*] --> PENDING: borrower sends request
    PENDING --> APPROVED: owner approves (item RESERVED)
    PENDING --> REJECTED: owner rejects, or another request wins
    PENDING --> CANCELLED: borrower cancels (free)
    APPROVED --> ACTIVE: owner enters borrower's OTP (item BORROWED)
    APPROVED --> CANCELLED: either side cancels, -20 (item AVAILABLE)
    ACTIVE --> RETURNED: owner confirms return
    RETURNED --> [*]
```

- **Approval** reserves the item, rejects competing pending requests in the same transaction, and issues a 4-digit handover OTP that only the borrower can see.
- **Handover** is recorded only when the owner enters that OTP.
- **Return** is inspected by the owner. `GOOD` makes the item `AVAILABLE` again. `DAMAGED` requires a note, moves the item to `MAINTENANCE` until the owner marks it fixed, and lets the borrower file a dispute.

### Karma

Every new account starts at 100. Each change is written to a per-user ledger.

| Event | Who | Karma |
| :--- | :--- | ---: |
| Registration | New user | +100 |
| Listing an item (first 3 only) | Owner | +5 |
| Lend completed | Owner | +15 |
| Returned on or before the end date, undamaged | Borrower | +10 |
| Returned late, undamaged | Borrower | −20 |
| Returned damaged (replaces the on-time or late result) | Borrower | −30 |
| Cancelling after approval | Whoever cancels | −20 |

Below **40** Karma, a user cannot send borrow requests and cannot hide their score.

### Reports and ratings

Users can report another member by `@username` with a 1–5 rating, a category and an optional screenshot. A report is labelled **Verified Transaction** if the two users share any borrow request, otherwise **Unverified Report** (see the limitation on this label below).

---

## Architecture

```mermaid
flowchart LR
    UI["React 18 + Vite SPA"] -- "JSON over HTTP, JWT bearer" --> API["FastAPI"]
    API -- SQLAlchemy --> DB[("SQLite (WAL)")]
    API -- "Pillow to WebP" --> FS[["Local uploads/"]]
```

| Layer | Technology |
| :--- | :--- |
| API | FastAPI, Pydantic v2 |
| Data | SQLAlchemy 2.x, SQLite |
| Auth | PyJWT (HS256, 7-day expiry), bcrypt |
| Media | Pillow: EXIF rotation, resize to fit 800×600, WebP |
| Web | React 18, Vite 5, Tailwind CSS 3, Axios, Lucide |

```text
backend/
  main.py        Routes, state transitions, Karma rules, startup migrations
  models.py      User, Item, BorrowRequest, KarmaLog, Complaint
  schemas.py     Request and response validation
  auth.py        Password hashing and JWT
  database.py    Engine, session, SQLite pragmas
  seed.py        Demo users, items and generated images
frontend/src/
  App.jsx        Top-level state
  api.js         API client
  components/    Marketplace, Dashboard and modals
```

---

## Quick start

**Requirements:** Python 3 and Node.js 18+. Verified with Python 3.13 and Node 22.

### 1. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows PowerShell: .venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

API docs are at <http://127.0.0.1:8000/docs>, the health check at `/api/health`. The first start creates the SQLite database and seeds demo data.

### 2. Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>.

### Run with Docker Compose

Alternatively, build and start both services in containers:

```bash
docker compose up --build
```

Then open <http://localhost:5173> (API docs at <http://localhost:8000/docs>). SQLite data and uploaded `.webp` media persist across restarts in the `borrowloop_data` and `borrowloop_uploads` named volumes.

### Demo accounts

Seeded whenever `APP_ENV` is not `production`. Use the **Demo** switcher in the bottom-left corner, or log in with password `pass123`.

| Email | Karma | Shows |
| :--- | ---: | :--- |
| `aarav@campus.edu` | 125 | A lender with an incoming request |
| `priya@campus.edu` | 110 | A borrower with a pending request |
| `kabir@campus.edu` | 35 | The below-40 borrowing block |

---

## Configuration

The backend does **not** load `.env` on its own. Copy `backend/.env.example` to `backend/.env`, then pass it explicitly:

```bash
uvicorn main:app --env-file .env --port 8000
```

The frontend (Vite) reads `frontend/.env` automatically.

| Variable | Default | Notes |
| :--- | :--- | :--- |
| `APP_ENV` | `development` | `production` disables demo seeding and enforces a strong secret |
| `BORROWLOOP_SECRET_KEY` | public dev key | In production: required, 32+ characters |
| `ENABLE_DEMO_LOGIN` | on outside production | Passwordless login. Never enable on a public host |
| `CORS_ORIGINS` | `localhost:5173`, `127.0.0.1:5173` | Comma-separated; `*` is ignored |
| `BORROWLOOP_DB_PATH` | `backend/borrowloop.db` | SQLite file location |
| `DATABASE_URL` | unset | Overrides SQLite. PostgreSQL is untested and no driver is installed |
| `BORROWLOOP_UPLOADS_DIR` | `backend/uploads` | Needs persistent storage when deployed |
| `VITE_API_URL` | `http://127.0.0.1:8000` | Backend base URL |
| `VITE_ENABLE_DEMO` | on in the dev server | Controls the demo switcher and auto-login |

---

## API

All routes are under `/api`. Routes marked 🔒 need `Authorization: Bearer <token>`.

| Area | Endpoints |
| :--- | :--- |
| Health | `GET /health` |
| Auth | `POST /auth/register` · `POST /auth/login` · `POST /auth/demo-login/{user_id}` (dev only) |
| Users | `GET /users` · `GET /users/public/{user_id}` · 🔒 `GET, PATCH /profile/me` |
| Items | `GET /items` · 🔒 `POST /items` · 🔒 `DELETE /items/{id}` · 🔒 `PATCH /items/{id}/mark-available` |
| Uploads | 🔒 `POST /uploads/image` (max 5 MB) |
| Borrowing | 🔒 `POST /items/{id}/request` · 🔒 `PATCH /requests/{id}/approve` · 🔒 `PATCH /requests/{id}/reject` |
| | 🔒 `POST /requests/{id}/cancel` · `confirm-handover` · `confirm-return` · `dispute` |
| Dashboard | 🔒 `GET /dashboard` |
| Reports | 🔒 `GET, POST /complaints` |

---

## Design decisions

| Decision | Why | Cost |
| :--- | :--- | :--- |
| Conditional `UPDATE ... WHERE status = ?` on approve, cancel and return | A stale transition returns `409` instead of applying twice, without explicit locks | Only protects the paths that use it; reject and handover do not yet |
| SQLite in WAL mode | No infrastructure, readers do not block the writer | One writer at a time, one host |
| Karma as a stored score plus a ledger | Cheap reads with an audit trail | The two can drift if a write path skips the ledger |
| OTP at handover | Cheap proof of an in-person exchange, no hardware | Only as strong as its attempt limit, which is missing today |
| Images on local disk | Simplest option for a demo | Lost on ephemeral hosts |

---

## Security Audit & Verification

Verified locally across static analysis, dependency CVEs, secret scanning, live DAST, and automated abuse tests (December 2026):

| Check | Tool / Method | Scope | Result |
| :--- | :--- | :--- | :--- |
| Static Analysis (SAST) | Bandit (`1.9.4`) | `backend/` (`2,997` LOC) | `0` High / `0` Medium / `2` Low* |
| Dependency Audit (Backend) | `pip-audit` (`2.10.1`) | `backend/requirements.txt` (migrated `python-jose` → `PyJWT`) | `0` known CVEs |
| Dependency Audit (Frontend) | `npm audit --omit=dev` | Production JS dependencies | `0` vulnerabilities |
| Secret Scanning | Gitleaks | Git history (`539.67 KB`) | `0` secrets leaked |
| Live Baseline Scan (DAST) | OWASP ZAP (`zap-baseline.py`) | `/openapi.json` (`34` URLs, passive baseline) | `65` Pass / `3` Warn† / `0` Fail |
| Security & Abuse Test Suite | `pytest` (`backend/tests/test_security.py`) | IDOR, JWT tampering, path traversal, upload abuse, PII privacy, concurrency | `15 / 15` passed (`0` warnings) |

*\*Bandit's 2 Low `B105` findings are the explicit dev-fallback and `.env.example` placeholder strings in `backend/auth.py` checked by `validate_auth_config()` to fail-fast in production.*  
*†ZAP's 3 passive warnings are informational/low: `Authentication Request Identified [10111]`, `Non-Storable Content [10049]` on dynamic API/error responses, and missing `Cross-Origin-Resource-Policy [90004]` header.*

---

## Known limitations

**Security**

- Demo login accepts any user ID and is enabled unless `APP_ENV=production`.
- Outside production the JWT secret falls back to a value that is public in this repository.
- The handover OTP has no attempt limit, so an owner can guess it without meeting the borrower.
- A user's address is visible on their public profile without login.
- There is no rate limiting.

**Correctness under concurrent requests**

- Approve racing reject can leave an item stuck in `RESERVED`.
- Cancel racing handover can both succeed.
- The 3-listing bonus cap and the duplicate-request check can be bypassed.

**Trust model**

- A request that was cancelled or rejected still earns the **Verified Transaction** label.
- Two cooperating accounts can farm Karma through repeated same-day loans.
- Lateness is judged by when the owner confirms the return, using the server's date.
- Disputes are recorded but nobody can resolve them.
- Deleting an item also deletes its borrow history.

**Engineering**

- Automated backend security & abuse-resistance tests exist (`backend/tests/test_security.py`, `15` passing tests covering IDOR, JWT tampering, path traversal, upload validation, PII privacy, and concurrency), while full frontend E2E tests (Playwright), a GitHub Actions CI pipeline, a database migration tool, and pinned Python versions are not yet set up.

---

## Roadmap

1. Lock down auth: opt-in demo login limited to seeded accounts, no default secret, private address.
2. Cap OTP attempts and apply guarded updates to every state transition.
3. Add `pytest` coverage for the lifecycle, Karma rules and the races above.
4. Count only completed handovers as verified, and limit Karma between the same pair of users.
5. Before any public deployment: PostgreSQL with Alembic, object storage, rate limiting and a moderation queue.
