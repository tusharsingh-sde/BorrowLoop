# BorrowLoop — Campus & Community Resource Sharing

**BorrowLoop** is a trust-first peer-to-peer campus resource-sharing web application built to solve **discovery, accountability, physical handover reliability, and participation incentives**—not a generic CRUD listing board.

---

## 1. Problem & Product Differentiation

Occasionally used campus items (scientific calculators, textbooks, sports gear, precision tools, USB-C hubs) sit idle in hostel rooms while nearby peers struggle to discover or reliably borrow them. BorrowLoop addresses both supply and trust through four core mechanisms:

1. **Karma / Trust Economy (`>= 40` Borrow Gate):**
   - Every student starts with **100 Karma**.
   - **Participate & Lend:** `+5` Karma on your first 3 listed items (anti-farming cap); `+15` Karma on completing a lend.
   - **Reliability Incentives:** `+10` Karma for on-time returns; `-20` Karma for overdue returns; `-20` Karma for cancelling after approval; `-30` Karma for returning an item damaged.
   - **Accountability Gate & Priority:** Users below **40 Karma** are blocked (`403`) from borrowing until they rebuild trust by lending or listing items. Incoming `PENDING` requests are prioritized by borrower Karma score.

2. **4-Digit OTP Physical Handover:**
   - Approving a request transitions the item to `RESERVED` and generates a random **4-digit `handover_otp`** visible only to the borrower in **My Dashboard**.
   - The item moves to `BORROWED` (`ACTIVE` request) only when the borrower meets the owner physically and the owner enters the 4-digit OTP.

3. **Anti-Flake Post-Approval Cancellation:**
   - Prevents `RESERVED` deadlocks when a pickup falls through: cancelling a `PENDING` request costs `0` Karma (borrower only), while cancelling an `APPROVED` request unlocks the item back to `AVAILABLE`, clears the OTP, and deducts `-20` Karma from whichever party flaked.

4. **Return Condition Inspection, `MAINTENANCE` State & Borrower Disputes:**
   - Owners inspect returned items as `GOOD` or `DAMAGED` (requiring a `>= 5`-char `damage_note`). Damaged returns penalize the borrower `-30` Karma (overriding on-time bonuses) and automatically lock the item in `MAINTENANCE` until the owner repairs it and clicks **Mark Fixed & Available**.
   - Borrowers can file a **Dispute Claim** (`POST /api/requests/{req_id}/dispute`) on a `DAMAGED` return with a reason (`>= 5` chars) to flag it for community review without blocking item maintenance.

5. **Profile Settings, Privacy Controls & Verified Complaint Box:**
   - **Profile Settings (`GET/PATCH /api/profile/me`):** Users can upload a compressed `.webp` DP, set a unique `@username`, update college/address/bio, toggle public phone visibility (`show_phone`), and toggle Karma visibility (`show_karma`)—with a strict accountability block preventing `< 40` Karma accounts from hiding their score.
   - **Complaint & Rating Box (`POST/GET /api/complaints`):** Users can tag any member via `@username` autocomplete, submit a 1–5 star rating, select an issue category, and upload a `.webp` screenshot proof. Backend rejects self-reports and flags each report as **Verified Transaction** or **Unverified Report** based on actual borrow history inside the private **Complaints** Dashboard tab.

---

## 2. Tech Stack

- **Backend (`backend/`):** Python 3.12, FastAPI, SQLAlchemy, SQLite (`backend/borrowloop.db`), Pydantic v2, Pillow (`.webp` image pipeline & `/uploads` static mount), JWT (`python-jose`, `passlib[bcrypt]`).
- **Frontend (`frontend/`):** React 18, Vite, Tailwind CSS, Axios, Lucide Icons.

---

## 3. Setup & Run Instructions

### Prerequisites
- Python 3.10+ (tested on Python 3.12)
- Node.js 18+ & npm

### Terminal 1 — Start Backend (`http://127.0.0.1:8000`)
```bash
cd backend
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
- Interactive Swagger API Docs: `http://127.0.0.1:8000/docs`
- SQLite database (`backend/borrowloop.db`) is automatically created and seeded on first startup.

### Terminal 2 — Start Frontend (`http://localhost:5173`)
```bash
cd frontend
npm install
npm run dev
```
- Open `http://localhost:5173` in your browser.

---

## 4. Pre-Seeded Demo Accounts

Use the floating **Demo Persona** switcher in the bottom-left corner (no password typing needed), or sign in manually via **Login / Register** with password `pass123`:

| Student | Email | Hostel Block | Starting Karma | Role in Demo |
| --- | --- | --- | --- | --- |
| **Aarav Sharma** (`@aarav`) | `aarav@campus.edu` | `Block A` | `125` (Trusted) | Primary lender (`show_phone=True`), 5 items & 1 incoming request from Priya |
| **Priya Verma** (`@priya`) | `priya@campus.edu` | `Block C` | `110` (Trusted) | Borrower & lender (`show_phone=False`), 3 items, 1 pending request & 1 filed report |
| **Kabir Singh** (`@kabir`) | `kabir@campus.edu` | `Block B` | `35` (Restricted `<40`) | Demonstrates `<40` Karma borrow gate & Hide-Karma block (`400`) |

---

## 5. Architecture Overview

```text
borrowloop/
├── backend/
│   ├── auth.py          # JWT HS256 token creation/verification & bcrypt hashing
│   ├── database.py      # SQLAlchemy SQLite engine (WAL mode, busy_timeout=5000, FK=ON)
│   ├── main.py          # FastAPI app, lifespan seeding/migration, WebP uploads, health & 23 REST endpoints
│   ├── models.py        # User (with privacy/profile), Item, BorrowRequest, KarmaLog, Complaint models
│   ├── schemas.py       # Pydantic v2 validation & response contracts
│   ├── seed.py          # Idempotent demo users, 8 campus items, 13 local .webp assets & karma ledger
│   ├── uploads/seed/    # 8 seeded item .webp cards + 5 category fallback .webp assets
│   ├── .env.example     # Backend environment config template
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api.js                       # Axios instance (VITE_API_URL), FormData upload, resolveImageUrl & error parser
│   │   ├── App.jsx                      # App state, auto demo-login, filters & toast stack
│   │   ├── main.jsx                     # Root mount wrapped in ErrorBoundary
│   │   ├── utils/format.js              # Date helpers, urgency badges, Karma tiers & status constants
│   │   └── components/
│   │       ├── ErrorBoundary.jsx        # React crash recovery UI with Reload & Try Again
│   │       ├── Navbar.jsx               # Sticky header, user menu dropdown, mobile bottom nav & Demo Persona switcher
│   │       ├── Marketplace.jsx          # Search, filters, .webp item cards & Public Profile preview modal
│   │       ├── Dashboard.jsx            # Thumbnails, OTP handover, Cancel, Return inspection, Maintenance, Dispute, Complaints & Karma ledger
│   │       ├── ProfileSettingsModal.jsx # WebP DP upload, @username, phone/Karma privacy toggles & bio
│   │       ├── ComplaintModal.jsx       # @username autocomplete, 1-5 star rating & WebP proof screenshot upload
│   │       ├── BorrowRequestModal.jsx   # Date selection & purpose submission
│   │       ├── ListItemModal.jsx        # Photo upload (auto-WebP) & listing creation (+5 Karma)
│   │       ├── AuthModal.jsx            # Sign In / Register
│   │       ├── Badges.jsx               # Color-coded Item, Request, Category & Karma badges
│   │       └── Toast.jsx                # Live backend error/success banner stack
│   ├── .env.example                     # Frontend VITE_API_URL config template
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.js
├── .gitignore
└── README.md
```

---

## 6. Edge Cases & State Machine Rules Enforced

1. **Self-Borrow Block (`400`):** Owners cannot request their own listed items.
2. **Low-Karma Gate (`403`):** Users with `karma_score < 40` are blocked from borrowing (`"Minimum 40 Karma required to borrow items"`).
3. **Availability Lock (`400`):** Items in `RESERVED`, `BORROWED`, or `MAINTENANCE` state cannot be requested.
4. **Date Validation (`400`):** Rejects `start_date < today` and `end_date < start_date`.
5. **Duplicate Request Guard (`400`):** Prevents multiple `PENDING`/`APPROVED`/`ACTIVE` requests by the same user on the same item.
6. **Atomic Single-Winner Lock (`409`):** Approving one request executes conditional SQL `UPDATE` statements (`Item.status == "AVAILABLE"`, `BorrowRequest.status == "PENDING"`) raising `409` on concurrent conflicts, generates a 4-digit `handover_otp`, and atomically marks competing `PENDING` requests as `REJECTED` in one DB commit.
7. **OTP Handover Guard (`400`):** `confirm-handover` rejects mismatched OTPs and keeps the OTP hidden from owner responses.
8. **Active Item Delete Protection (`400`):** Owners cannot delete items in `RESERVED` or `BORROWED` status (allowed only for `AVAILABLE` or `MAINTENANCE`).
9. **Anti-Flake Cancellation (`400`/`403`):** `PENDING` cancellation (borrower only, `0` penalty); `APPROVED` cancellation (borrower or owner, unlocks item to `AVAILABLE`, clears OTP, `-20` Karma penalty logged).
10. **Damaged Return, Maintenance & Dispute Flow:** `DAMAGED` return requires a `>= 5`-char `damage_note`, deducts `-30` Karma from the borrower (even if on time), sets item to `MAINTENANCE`, and requires owner action (`PATCH /api/items/{id}/mark-available`) to restore availability. Borrowers can submit one dispute (`POST /api/requests/{id}/dispute`) logged for community review.
11. **Listing Karma Cap:** Only the first 3 listed items per user earn `+5` Karma (`karma_awarded: 5 | 0`), preventing spam listing Karma farming.
12. **Hide-Karma Accountability Guard (`400`) & Phone Privacy:** Restricted users (`< 40` Karma) are blocked from hiding their Karma score; public profiles & Marketplace cards strictly respect `show_phone` and `show_karma`.
13. **Anti-Abuse Complaint Verification:** Self-reports are rejected (`400`), `@username` lookups return `404` when missing, and reports carry a server-verified `Verified Transaction` vs `Unverified Report` badge inside the private Dashboard `Complaints` tab.

---

## 7. Environment Variables & Production Notes

Reference templates are provided in [backend/.env.example](backend/.env.example) and [frontend/.env.example](frontend/.env.example).

### Backend Environment Variables
- `APP_ENV`: `development` (default) or `production`.
- `BORROWLOOP_SECRET_KEY`: JWT signing secret. **Startup fails fast (`RuntimeError`)** if `APP_ENV=production` and this variable is missing, left on the dev/placeholder value, or shorter than 32 characters.
- `CORS_ORIGINS`: Comma-separated allowed origins (defaults to `http://localhost:5173,http://127.0.0.1:5173`; wildcard `*` is stripped).
- `ENABLE_DEMO_LOGIN`: Enables/disables `POST /api/auth/demo-login/{user_id}` (`true` by default in `development`; `false` by default in `production` -> returns HTTP `403`).
- `BORROWLOOP_DB_PATH` / `DATABASE_URL` / `BORROWLOOP_UPLOADS_DIR`: Optional storage overrides (SQLite `PRAGMA` migrations and demo seeding are skipped automatically when `DATABASE_URL` targets Postgres or `APP_ENV=production`).

### Frontend Environment Variables
- `VITE_API_URL`: Backend base URL (defaults to `http://127.0.0.1:8000`, trailing slashes trimmed).
- `VITE_ENABLE_DEMO`: Enables/disables the floating **Demo Persona** switcher, auto demo-login, and demo password hints (defaults to `true` in Vite dev; set `false` for production builds).

### Health Check & Security Headers
- `GET /api/health` executes `SELECT 1` against the configured database and returns `{"status": "ok", "env": ..., "db": "connected"}` (`503` on DB failure).
- HTTP responses include `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, and `Referrer-Policy: strict-origin-when-cross-origin`, with unhandled `500` errors masked cleanly (`{"detail": "Internal server error"}`).

### Before Public Cloud Deployment
- **Database:** Switch from local SQLite (`borrowloop.db`) to managed PostgreSQL (e.g., Neon/Supabase) with Alembic migrations and row-level locking (`SELECT ... FOR UPDATE`).
- **Media Storage:** Move `backend/uploads/` `.webp` files to durable object storage (S3, Cloudflare R2, or Supabase Storage) so container restarts do not erase uploaded photos/proofs.
- **Edge Security:** Add reverse-proxy HTTPS termination and rate limiting on `/api/auth/*`, `/api/uploads/image`, and `/api/complaints`.
