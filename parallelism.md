# BorrowLoop — Parallel Execution Protocol (2+1 Wave Model)

## 1. Strict Folder Ownership (Prevents File Collisions)
- **Agent 1 (Backend Architect):** Reads `@agent.md` and `@rules.md`. Writes ONLY inside `backend/`.
- **Agent 2 (Frontend Builder):** Reads `@agent.md` and `@rules.md`. Writes ONLY inside `frontend/`.
- **Agent 3 (Integration, Twist & QA — Wave 2):** Runs ONLY after Agents 1 & 2 finish. Can edit `backend/`, `frontend/`, and root `README.md`.

## 2. Execution Waves
- **Wave 1 (Run Agent 1 & Agent 2 IN PARALLEL right now — Target: 35 mins):**
  - Open two parallel agent threads in Antigravity IDE and paste the two Wave 1 prompts below simultaneously.
- **Gate 1 (2-Minute Manual Check):**
  - Terminal 1: `cd backend && pip install -r requirements.txt && uvicorn main:app --reload`
  - Terminal 2: `cd frontend && npm install && npm run dev`
  - Confirm backend seeds SQLite cleanly and frontend renders without console errors.
- **Wave 2 (Run Agent 3 — Target: 20 mins):**
  - Spawn Agent 3 to fix any API integration mismatches, apply the surprise requirement twist, verify all 8 edge cases, and write `README.md`.

## 3. Copy-Paste Prompts for Antigravity Agents

### Prompt for Agent 1 (Backend — Run in Parallel)
> Read `@agent.md` and `@rules.md`. Build the complete FastAPI + SQLite backend inside `backend/` strictly following the schema, endpoints, auto-seed data, and all 8 edge-case validations in `rules.md`. Enable CORS for `http://localhost:5173` and `*`. Include `backend/requirements.txt`. Do NOT touch `frontend/` and do NOT start a blocking server loop.

### Prompt for Agent 2 (Frontend — Run in Parallel)
> Read `@agent.md` and `@rules.md`. Build a clean, responsive React + Vite + Tailwind CSS frontend inside `frontend/` strictly wired to the API contract in `agent.md` (`http://127.0.0.1:8000`). Include: (1) Navbar with BorrowLoop branding, current user's live Karma badge, and 1-Click Demo User Switcher (Aarav, Priya, Kabir) + Login/Register modal; (2) Marketplace view with search, category filter, status filter, item cards showing owner Karma, and Borrow Request modal; (3) "List an Item" modal; (4) "My Dashboard" tab with Incoming Requests (Approve, Reject, Enter 4-digit OTP to Confirm Handover, Confirm Return), My Borrowed/Requested Items (showing the 4-digit handover OTP when Approved), My Listed Items (with Delete button disabled/blocked when not Available), and Karma History ledger. Do NOT touch `backend/` and do NOT run blocking dev servers.

### Prompt for Agent 3 (Wave 2 Integration & Polish — Run After Gate 1)
> Read `@agent.md` and `@rules.md`. Inspect both `backend/` and `frontend/` to verify 100% endpoint, field-name, and auth-header alignment. Fix any integration bugs, verify all 8 edge cases work end-to-end, and create a clean root `README.md` with exact run instructions, architecture overview, edge cases handled, and demo user credentials.
