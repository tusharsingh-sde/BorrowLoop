# BorrowLoop — Strict Engineering & Execution Rules

## 1. Speed & Anti-Loop Rules (2-Hour Sprint)
- **Zero Blocking Loops:** NEVER run `uvicorn --reload`, `npm run dev`, watch-mode tests, or `git` commands inside agent verification loops. Write code cleanly and exit.
- **No Stubs or Placeholders:** Every button, form, modal, and API route must be 100% functional. No `TODO` comments or fake frontend-only mock state.
- **Zero External Dependencies:** SQLite local file only. No external cloud DBs, Redis, or paid API keys.

## 2. Mandatory Backend Edge-Case Enforcement
Every validation failure must return a clear HTTP `400` or `403` with `{"detail": "<human readable reason>"}`:
1. **Self-Borrow Prevention:** Owner cannot request their own item (`400`).
2. **Karma Threshold Gate:** Borrower with `karma_score < 40` cannot create a borrow request (`403`: `"Minimum 40 Karma required to borrow items"`).
3. **Availability Lock:** Cannot request an item where `status != "AVAILABLE"` (`400`, including `RESERVED`, `BORROWED`, and `MAINTENANCE`).
4. **Date Validation:** Reject if `end_date < start_date` or `start_date < today` (`400`).
5. **Duplicate Request Guard:** Same user cannot submit multiple `PENDING`/`APPROVED`/`ACTIVE` requests for the same item (`400`).
6. **Atomic Single-Winner Lock (`409`):** Approving one request MUST execute conditional SQL updates (`Item.status == "AVAILABLE"` -> `"RESERVED"`, `BorrowRequest.status == "PENDING"` -> `"APPROVED"`) raising `409` on concurrent races, and reject all competing `PENDING` requests in the same DB commit.
7. **Active Item Delete Protection:** `DELETE /api/items/{id}` must fail (`400`) if `item.status` is `RESERVED` or `BORROWED` (allowed for `AVAILABLE` and `MAINTENANCE`).
8. **OTP Verification:** `confirm-handover` must fail (`400`) if submitted `otp` does not match `handover_otp`.
9. **Anti-Flake Cancellation:** `PENDING` requests can be cancelled by borrower (`0` Karma); `APPROVED` requests can be cancelled by either borrower or owner (`CANCELLED`, OTP cleared, item reset to `AVAILABLE`, `-20` Karma logged for canceller).
10. **Return Condition, Maintenance & Dispute Gate:** `DAMAGED` returns require a `damage_note` (`>= 5` chars), move the item to `MAINTENANCE` (blocked from new requests until owner calls `mark-available`), penalize borrower `-30` Karma regardless of return date, and allow the borrower to file a `dispute` once with a reason (`>= 5` chars).
11. **Listing Karma Anti-Farm Cap:** `+5` listing Karma bonus applies only to a user's first 3 listed items (`karma_awarded: 5 | 0`).
12. **Profile Privacy & Low-Karma Accountability Guard:** Only users with `karma_score >= 40` can set `show_karma = False` (`400` otherwise); public profile & Marketplace cards strictly mask `phone` (`show_phone=False`) and `karma_score` (`show_karma=False && karma_score >= 40`).
13. **Complaint & Rating Verification:** Self-reporting is blocked (`400`); backend computes `has_prior_transaction` (`Verified Transaction` vs `Unverified Report`) and isolates reports inside the private Dashboard `Complaints` tab.

## 3. Mandatory Frontend UX Rules
- **1-Click Demo User Switcher:** Floating `Demo Persona` switcher calling `POST /api/auth/demo-login/{user_id}` so anyone can switch between Aarav (125), Priya (110), and Kabir (35) in 1 click without typing passwords.
- **Visible Error Feedback:** Always render backend `error.response.data.detail` in a visible toast/banner positioned clear of navbar controls (`top-16` mobile / `bottom-5` desktop).
- **Visual Clarity:** Soft cool slate canvas (`bg-slate-50`) with crisp white cards, Cobalt Blue (`blue-600`) primary demand actions, Trust Emerald (`emerald-600`) supply/Karma highlights, and semantic status badges (`AVAILABLE` emerald, `RESERVED` amber, `BORROWED` sky, `MAINTENANCE` orange) plus Karma badges (`>=100` emerald, `40-99` amber, `<40` rose).

## 4. Packaging & Submission Hygiene
- Include a root `README.md` with exact setup & run commands for backend and frontend plus demo user credentials.
- Exclude `node_modules/`, `.venv/`, `venv/`, `__pycache__/`, `dist/`, `build/`, `.git/`, and `.env` when creating the final submission ZIP.
