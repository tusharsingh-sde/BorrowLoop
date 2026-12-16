# BorrowLoop — Agent Architecture & API Contract

## 1. Mission & Core Differentiation
Build **BorrowLoop**, a campus & residential community resource-sharing web application that solves **discovery, reliability, and participation**—not a generic CRUD listing board.
- **Trust & Participation Engine:** Users start with `100` Karma points. Listing items, lending, and on-time returns earn Karma; late returns penalize Karma. Users below `40` Karma are restricted from borrowing.
- **4-Digit OTP Physical Handover:** Approving a borrow request reserves the item and generates a 4-digit `handover_otp`. The item transitions to `BORROWED` only when the owner verifies the borrower's OTP at physical pickup.

## 2. Locked Tech Stack
- **Backend (`backend/`):** Python, FastAPI, SQLAlchemy, SQLite (`backend/borrowloop.db`), Pydantic, Pillow (`.webp` image optimization & static `/uploads`), JWT (`python-jose`, `passlib[bcrypt]`). Port: `8000`.
- **Frontend (`frontend/`):** React (Vite), Tailwind CSS, Lucide Icons, Axios. Port: `5173`.

## 3. Database Schema (Single Source of Truth)
1. **`users`**
   - `id` (int, PK), `name` (str), `username` (str, unique, nullable), `email` (str, unique), `password_hash` (str), `hostel_block` (str), `avatar_url` (str, nullable), `phone` (str, nullable), `show_phone` (bool, default `False`), `address` (str, nullable), `college` (str, nullable), `bio` (str, nullable), `show_karma` (bool, default `True`), `karma_score` (int, default `100`), `created_at` (datetime)
2. **`items`**
   - `id` (int, PK), `owner_id` (int, FK -> `users.id`), `title` (str), `description` (str), `category` (enum: `Books`, `Calculators`, `Sports`, `Tools`, `Electronics`), `condition` (enum: `Like New`, `Good`, `Fair`), `status` (enum: `AVAILABLE`, `RESERVED`, `BORROWED`, `MAINTENANCE`, default `AVAILABLE`), `image_url` (str, nullable), `created_at` (datetime)
3. **`borrow_requests`**
   - `id` (int, PK), `item_id` (int, FK -> `items.id`), `borrower_id` (int, FK -> `users.id`), `start_date` (date `YYYY-MM-DD`), `end_date` (date `YYYY-MM-DD`), `purpose` (str), `status` (enum: `PENDING`, `APPROVED`, `REJECTED`, `ACTIVE`, `RETURNED`, `CANCELLED`, default `PENDING`), `handover_otp` (str, nullable), `returned_at` (datetime, nullable), `return_condition` (str, nullable: `GOOD` | `DAMAGED`), `damage_note` (str, nullable), `is_disputed` (bool, default `False`), `dispute_reason` (str, nullable), `created_at` (datetime)
   - Composite indexes: `(item_id, status)`, `(borrower_id, status)`
4. **`karma_logs`**
   - `id` (int, PK), `user_id` (int, FK -> `users.id`), `delta` (int), `reason` (str), `created_at` (datetime)
   - Composite index: `(user_id, created_at)`
5. **`complaints`**
   - `id` (int, PK), `reporter_id` (int, FK -> `users.id`), `reported_user_id` (int, FK -> `users.id`), `rating` (int `1..5`), `category` (enum: `Damaged Item`, `Late Return`, `No-Show`, `Misbehavior`, `Other`), `description` (str), `proof_image_url` (str, nullable), `has_prior_transaction` (bool, default `False`), `status` (enum: `OPEN`, `UNDER_REVIEW`, `RESOLVED`, default `OPEN`), `created_at` (datetime)

## 4. Locked REST API Contract (Base URL: `http://127.0.0.1:8000`)
- `POST /api/auth/register` -> body `{name, email, password, hostel_block}` -> `{access_token, user}`
- `POST /api/auth/login` -> body `{email, password}` -> `{access_token, user}`
- `POST /api/auth/demo-login/{user_id}` -> `{access_token, user}`
- `GET /api/users` -> `[{id, name, username, avatar_url, hostel_block, show_karma, karma_score (masked if !show_karma && >= 40), is_restricted}]` (`OwnerPublic` — no PII email/phone/address)
- `GET /api/profile/me` (Auth) -> returns authenticated user's full `UserOut`
- `PATCH /api/profile/me` (Auth) -> updates profile (`name`, `username`, `email`, `phone`, `show_phone`, `hostel_block`, `address`, `college`, `bio`, `avatar_url`, `show_karma`); blocks `show_karma=False` if `karma_score < 40` (`400`)
- `GET /api/users/public/{user_id}` -> returns `PublicUserProfile` (masks `phone` if `!show_phone`, masks `karma_score` if `!show_karma && karma_score >= 40`, includes `items_count`, `avg_rating`, `complaints_count`)
- `POST /api/complaints` (Auth) -> body `{target_username, rating, category, description, proof_image_url?}` -> rejects self-report (`400`), checks prior borrow history (`has_prior_transaction`), creates `Complaint`
- `GET /api/complaints` (Auth) -> `{filed_by_me, against_me}` ordered newest first
- `GET /api/items?search=&category=&status=` -> `[{id, title, description, category, condition, status, image_url, owner: {id, name, hostel_block, karma_score}, created_at}]`
- `POST /api/uploads/image` (Auth, `multipart/form-data` `file`) -> validates `<= 5 MB` image via Pillow, EXIF-orients, resizes max `800x600`, saves compressed `.webp` (`quality=80`) to `backend/uploads/`, returns `{image_url, format: "webp"}`
- `POST /api/items` (Auth) -> body `{title, description, category, condition, image_url?}` -> creates item (auto-assigns `/uploads/seed/default-*.webp` if `image_url` omitted), awards `+5` karma to owner (capped at first 3 listed items; returns `karma_awarded: 5 | 0`)
- `DELETE /api/items/{item_id}` (Auth) -> owner only; allowed ONLY if `status` is `AVAILABLE` or `MAINTENANCE`
- `PATCH /api/items/{item_id}/mark-available` (Auth) -> owner only; transitions item from `MAINTENANCE` back to `AVAILABLE`
- `POST /api/items/{item_id}/request` (Auth) -> body `{start_date, end_date, purpose}` -> creates `PENDING` request
- `PATCH /api/requests/{req_id}/approve` (Auth) -> owner only; atomic conditional SQL updates (`409` on conflict) set request `APPROVED`, generate 4-digit `handover_otp`, set item `RESERVED`, auto-reject competing `PENDING` requests
- `PATCH /api/requests/{req_id}/reject` (Auth) -> owner only; sets `PENDING` request to `REJECTED`
- `POST /api/requests/{req_id}/cancel` (Auth) -> if `PENDING`, borrower only (`0` Karma); if `APPROVED`, borrower or owner (`CANCELLED`, clears `handover_otp`, resets item `AVAILABLE`, `-20` Karma to canceller)
- `POST /api/requests/{req_id}/confirm-handover` (Auth) -> body `{otp}` -> owner only; verifies `otp == handover_otp`, sets request `ACTIVE`, item `BORROWED`
- `POST /api/requests/{req_id}/confirm-return` (Auth) -> body `{return_condition: "GOOD" | "DAMAGED", damage_note?: str}` -> owner only; `DAMAGED` requires `damage_note` (`>= 5` chars); sets request `RETURNED`, `returned_at = now`, awards owner `+15` karma; if `GOOD` sets item `AVAILABLE` and borrower `+10` (`today <= end_date`) else `-20`; if `DAMAGED` sets item `MAINTENANCE` and borrower `-30` karma
- `POST /api/requests/{req_id}/dispute` (Auth) -> body `{reason}` (`>= 5` chars) -> borrower only on `RETURNED` + `DAMAGED` requests; sets `is_disputed = True`, `dispute_reason`, logs `0` delta audit `KarmaLog`
- `GET /api/dashboard` (Auth) -> `{user, karma_logs, my_items, incoming_requests, my_requests}`

## 5. Startup Seed Data (Run if `users` table is empty)
- **Users (password `pass123` for all):**
  1. `Aarav Sharma` (`aarav@campus.edu`, `Block A`, karma `125`)
  2. `Priya Verma` (`priya@campus.edu`, `Block C`, karma `110`)
  3. `Kabir Singh` (`kabir@campus.edu`, `Block B`, karma `35` — low-karma restricted test user)
- **Items:** 8 realistic campus items across all 5 categories owned by Aarav and Priya, plus 1 initial `PENDING` request from Priya on one of Aarav's items.
