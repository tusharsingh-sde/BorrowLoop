"""Security and abuse-resistance test suite for BorrowLoop backend."""

import base64
from concurrent.futures import ThreadPoolExecutor
import datetime
import json
from pathlib import Path
import sys
from typing import Generator

import jwt
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, event
from sqlalchemy.orm import Session, sessionmaker

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

import auth
import database
import main
from database import Base
from seed import seed_database


def _make_b64url(data: dict) -> str:
    raw = json.dumps(data, separators=(",", ":")).encode("utf-8")
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def _auth_headers(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture()
def isolated_env(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> Generator[tuple[TestClient, sessionmaker], None, None]:
    """Provide a FastAPI TestClient wired to an isolated temp SQLite DB and uploads dir."""
    db_path = tmp_path / "test_security.db"
    uploads_dir = tmp_path / "uploads"
    seed_dir = uploads_dir / "seed"
    seed_dir.mkdir(parents=True, exist_ok=True)

    engine = create_engine(
        f"sqlite:///{db_path.as_posix()}",
        connect_args={"check_same_thread": False},
    )

    @event.listens_for(engine, "connect")
    def _configure_sqlite(dbapi_conn, _conn_record):
        database._set_sqlite_pragma(dbapi_conn, _conn_record)

    TestingSession = sessionmaker(autocommit=False, autoflush=False, bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSession()
    seed_database(db)
    db.close()

    def override_get_db() -> Generator[Session, None, None]:
        session = TestingSession()
        try:
            yield session
        finally:
            session.close()

    monkeypatch.setattr(main, "UPLOADS_DIR", uploads_dir)
    monkeypatch.setattr(main, "SEED_UPLOADS_DIR", seed_dir)
    main.app.dependency_overrides[database.get_db] = override_get_db
    try:
        client = TestClient(main.app)
        yield client, TestingSession
    finally:
        main.app.dependency_overrides.clear()
        engine.dispose()


def _demo_token(client: TestClient, user_id: int) -> str:
    res = client.post(f"/api/auth/demo-login/{user_id}")
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def _future_dates() -> tuple[str, str]:
    today = datetime.date.today()
    return today.isoformat(), (today + datetime.timedelta(days=2)).isoformat()


# ---------------------------------------------------------------------------
# 1. IDOR / Broken Access Control
# ---------------------------------------------------------------------------


def test_idor_user_b_blocked_from_user_a_item_and_request_actions(isolated_env):
    client, _ = isolated_env
    token_a = _demo_token(client, 1)  # Aarav (owns item 1, req 1 from Priya)
    token_b = _demo_token(client, 2)  # Priya (borrower on req 1, not owner)
    token_c = _demo_token(client, 3)  # Kabir (unrelated user)

    headers_a = _auth_headers(token_a)
    headers_b = _auth_headers(token_b)
    headers_c = _auth_headers(token_c)

    # User B cannot delete User A's item
    assert client.delete("/api/items/1", headers=headers_b).status_code == 403

    # User B cannot mark User A's item available
    assert client.patch("/api/items/1/mark-available", headers=headers_b).status_code == 403

    # Locate seeded PENDING request from Priya on Aarav's item 1
    req_id = client.get("/api/dashboard", headers=headers_a).json()["incoming_requests"][0]["id"]

    # User B (borrower) and User C (unrelated) cannot approve User A's item request
    assert client.patch(f"/api/requests/{req_id}/approve", headers=headers_b).status_code == 403
    assert client.patch(f"/api/requests/{req_id}/approve", headers=headers_c).status_code == 403

    # User A approves -> User B retrieves OTP, then User B & C still cannot confirm handover
    assert client.patch(f"/api/requests/{req_id}/approve", headers=headers_a).status_code == 200
    otp = next(
        r["handover_otp"]
        for r in client.get("/api/dashboard", headers=headers_b).json()["my_requests"]
        if r["id"] == req_id
    )
    assert (
        client.post(
            f"/api/requests/{req_id}/confirm-handover",
            headers=headers_b,
            json={"otp": otp},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/requests/{req_id}/confirm-handover",
            headers=headers_c,
            json={"otp": otp},
        ).status_code
        == 403
    )

    # User A confirms handover -> User B & C cannot confirm return
    assert (
        client.post(
            f"/api/requests/{req_id}/confirm-handover",
            headers=headers_a,
            json={"otp": otp},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/requests/{req_id}/confirm-return",
            headers=headers_b,
            json={"return_condition": "GOOD"},
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/requests/{req_id}/confirm-return",
            headers=headers_c,
            json={"return_condition": "GOOD"},
        ).status_code
        == 403
    )


def test_idor_owner_cannot_dispute_borrower_return(isolated_env):
    client, _ = isolated_env
    token_a = _demo_token(client, 1)  # Aarav (owner)
    token_b = _demo_token(client, 2)  # Priya (borrower)
    headers_a = _auth_headers(token_a)
    headers_b = _auth_headers(token_b)

    req_id = client.get("/api/dashboard", headers=headers_a).json()["incoming_requests"][0]["id"]
    assert client.patch(f"/api/requests/{req_id}/approve", headers=headers_a).status_code == 200
    otp = next(
        r["handover_otp"]
        for r in client.get("/api/dashboard", headers=headers_b).json()["my_requests"]
        if r["id"] == req_id
    )
    assert (
        client.post(
            f"/api/requests/{req_id}/confirm-handover",
            headers=headers_a,
            json={"otp": otp},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/requests/{req_id}/confirm-return",
            headers=headers_a,
            json={"return_condition": "DAMAGED", "damage_note": "Cracked battery cover"},
        ).status_code
        == 200
    )

    # Owner (User A) cannot file a borrower dispute on User B's borrow request
    res = client.post(
        f"/api/requests/{req_id}/dispute",
        headers=headers_a,
        json={"reason": "Owner trying to spoof borrower dispute"},
    )
    assert res.status_code == 403


# ---------------------------------------------------------------------------
# 2. JWT & Auth Tampering
# ---------------------------------------------------------------------------


def test_jwt_tampering_rejected_with_401(isolated_env):
    client, _ = isolated_env

    # Expired token
    expired_token = auth.create_access_token(
        {"sub": "1"},
        expires_delta=datetime.timedelta(minutes=-10),
    )
    assert client.get("/api/profile/me", headers=_auth_headers(expired_token)).status_code == 401

    # Invalid signature (signed with wrong key)
    wrong_sig_token = jwt.encode(
        {
            "sub": "1",
            "exp": datetime.datetime.now(datetime.timezone.utc)
            + datetime.timedelta(hours=1),
        },
        "attacker-forged-secret-key-at-least-32-bytes",
        algorithm="HS256",
    )
    assert (
        client.get("/api/profile/me", headers=_auth_headers(wrong_sig_token)).status_code
        == 401
    )

    # Unsigned alg: none token
    none_header = _make_b64url({"alg": "none", "typ": "JWT"})
    none_payload = _make_b64url({"sub": "1", "exp": 9999999999})
    alg_none_token = f"{none_header}.{none_payload}."
    assert (
        client.get("/api/profile/me", headers=_auth_headers(alg_none_token)).status_code
        == 401
    )

    # Missing Bearer prefix or missing Authorization header
    valid_token = _demo_token(client, 1)
    assert client.get("/api/profile/me").status_code == 401
    assert (
        client.get("/api/profile/me", headers={"Authorization": valid_token}).status_code
        == 401
    )
    assert (
        client.get(
            "/api/profile/me",
            headers={"Authorization": f"Token {valid_token}"},
        ).status_code
        == 401
    )


def test_production_secret_validation_fail_fast(monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setenv("APP_ENV", "production")

    for bad_secret in (
        "",
        auth.DEFAULT_DEV_SECRET_KEY,
        auth.PLACEHOLDER_SECRET_KEY,
        "too-short-31-character-secret!!",
    ):
        monkeypatch.setenv("BORROWLOOP_SECRET_KEY", bad_secret)
        with pytest.raises(RuntimeError):
            auth.validate_auth_config()

    monkeypatch.setenv("BORROWLOOP_SECRET_KEY", "s" * 32)
    auth.validate_auth_config()


def test_demo_login_disabled_flag_returns_403(
    isolated_env, monkeypatch: pytest.MonkeyPatch
):
    client, _ = isolated_env
    monkeypatch.setenv("ENABLE_DEMO_LOGIN", "false")
    res = client.post("/api/auth/demo-login/1")
    assert res.status_code == 403


# ---------------------------------------------------------------------------
# 3. Input, Path Traversal & Media Upload Abuse
# ---------------------------------------------------------------------------


@pytest.mark.parametrize(
    "bad_path",
    [
        "javascript:alert(1)",
        "../../etc/passwd",
        "/uploads/../../etc/passwd",
        "https://evil.com/x.png",
    ],
)
def test_media_path_traversal_and_url_injection_rejected(isolated_env, bad_path: str):
    client, _ = isolated_env
    headers_a = _auth_headers(_demo_token(client, 1))

    # avatar_url on ProfileSettings
    res_avatar = client.patch(
        "/api/profile/me",
        headers=headers_a,
        json={"avatar_url": bad_path},
    )
    assert res_avatar.status_code == 422

    # image_url on ItemCreate
    res_item = client.post(
        "/api/items",
        headers=headers_a,
        json={
            "title": "Test Item",
            "description": "Valid description here",
            "category": "Tools",
            "condition": "Good",
            "image_url": bad_path,
        },
    )
    assert res_item.status_code == 422

    # proof_image_url on ComplaintCreate
    res_complaint = client.post(
        "/api/complaints",
        headers=headers_a,
        json={
            "target_username": "@priya",
            "rating": 2,
            "category": "Other",
            "description": "Valid length complaint description for test.",
            "proof_image_url": bad_path,
        },
    )
    assert res_complaint.status_code == 422


def test_upload_rejects_fake_png_script_and_oversized_payload(isolated_env):
    client, _ = isolated_env
    headers_a = _auth_headers(_demo_token(client, 1))

    # Fake PNG containing HTML/JS script
    res_fake = client.post(
        "/api/uploads/image",
        headers=headers_a,
        files={
            "file": (
                "evil.png",
                b"<script>alert('xss')</script>",
                "image/png",
            )
        },
    )
    assert res_fake.status_code == 400

    # >5 MB payload
    oversized = b"\x89PNG\r\n\x1a\n" + (b"A" * (5 * 1024 * 1024 + 1))
    res_big = client.post(
        "/api/uploads/image",
        headers=headers_a,
        files={"file": ("huge.png", oversized, "image/png")},
    )
    assert res_big.status_code == 400


@pytest.mark.parametrize("bad_password", ["12345", "a" * 73])
def test_registration_password_length_boundaries(isolated_env, bad_password: str):
    client, _ = isolated_env
    res = client.post(
        "/api/auth/register",
        json={
            "name": "Boundary User",
            "email": "boundary@campus.edu",
            "password": bad_password,
            "hostel_block": "Block A",
        },
    )
    assert res.status_code == 422


# ---------------------------------------------------------------------------
# 4. Privacy & PII Leaks
# ---------------------------------------------------------------------------


def test_users_endpoint_hides_pii_and_respects_show_karma(isolated_env):
    client, _ = isolated_env
    headers_a = _auth_headers(_demo_token(client, 1))  # Aarav (125 Karma)
    headers_c = _auth_headers(_demo_token(client, 3))  # Kabir (35 Karma)

    # Aarav (>=40 Karma) hides Karma
    assert (
        client.patch(
            "/api/profile/me",
            headers=headers_a,
            json={"show_karma": False},
        ).status_code
        == 200
    )

    users_res = client.get("/api/users")
    assert users_res.status_code == 200
    users = users_res.json()
    assert len(users) == 3

    for user in users:
        assert "email" not in user
        assert "phone" not in user
        assert "address" not in user

    aarav = next(u for u in users if u["username"] == "aarav")
    assert aarav["show_karma"] is False
    assert aarav["karma_score"] is None

    # Restricted user (<40 Karma) cannot hide Karma
    res_kabir = client.patch(
        "/api/profile/me",
        headers=headers_c,
        json={"show_karma": False},
    )
    assert res_kabir.status_code == 400


# ---------------------------------------------------------------------------
# 5. Race Condition & Security Headers
# ---------------------------------------------------------------------------


def test_concurrent_approve_cancel_and_return_prevent_double_karma(isolated_env):
    client, _ = isolated_env
    headers_a = _auth_headers(_demo_token(client, 1))  # Aarav (125)
    headers_b = _auth_headers(_demo_token(client, 2))  # Priya (110)
    start_date, end_date = _future_dates()

    # A. Concurrent approve on two competing PENDING requests on item 2
    req_b = client.post(
        "/api/items/2/request",
        headers=headers_b,
        json={"start_date": start_date, "end_date": end_date, "purpose": "Midterm"},
    ).json()["id"]
    # Give Kabir +5 Karma via listing an item? No, register a fresh 100-Karma user D
    token_d = client.post(
        "/api/auth/register",
        json={
            "name": "Dev User",
            "email": "dev@campus.edu",
            "password": "password123",
            "hostel_block": "Block D",
        },
    ).json()["access_token"]
    headers_d = _auth_headers(token_d)
    req_d = client.post(
        "/api/items/2/request",
        headers=headers_d,
        json={"start_date": start_date, "end_date": end_date, "purpose": "Assignment"},
    ).json()["id"]

    with ThreadPoolExecutor(max_workers=2) as pool:
        f1 = pool.submit(
            client.patch, f"/api/requests/{req_b}/approve", headers=headers_a
        )
        f2 = pool.submit(
            client.patch, f"/api/requests/{req_d}/approve", headers=headers_a
        )
        approve_codes = sorted([f1.result().status_code, f2.result().status_code])

    assert approve_codes[0] == 200
    assert approve_codes[1] in (400, 409)

    # Duplicate approve on the already-approved request fails cleanly
    winner_req = req_b if client.get("/api/dashboard", headers=headers_b).json()["my_requests"][0]["status"] == "APPROVED" else req_d
    assert client.patch(f"/api/requests/{winner_req}/approve", headers=headers_a).status_code in (400, 409)

    # B. Concurrent / duplicate cancel on an APPROVED request deducts -20 Karma only once
    # Cancel winner_req as owner Aarav (125 -> 105)
    with ThreadPoolExecutor(max_workers=2) as pool:
        c1 = pool.submit(
            client.post, f"/api/requests/{winner_req}/cancel", headers=headers_a
        )
        c2 = pool.submit(
            client.post, f"/api/requests/{winner_req}/cancel", headers=headers_a
        )
        cancel_codes = sorted([c1.result().status_code, c2.result().status_code])

    assert cancel_codes[0] == 200
    assert cancel_codes[1] in (400, 409)
    assert client.get("/api/dashboard", headers=headers_a).json()["user"]["karma_score"] == 105
    # Sequential duplicate cancel also rejected
    assert client.post(f"/api/requests/{winner_req}/cancel", headers=headers_a).status_code in (400, 409)
    assert client.get("/api/dashboard", headers=headers_a).json()["user"]["karma_score"] == 105

    # C. Concurrent / duplicate confirm-return on ACTIVE request credits Karma only once
    # Use seeded request 1 (Priya on Aarav's item 1)
    req_1 = next(
        r["id"]
        for r in client.get("/api/dashboard", headers=headers_a).json()["incoming_requests"]
        if r["item_id"] == 1 and r["status"] == "PENDING"
    )
    assert client.patch(f"/api/requests/{req_1}/approve", headers=headers_a).status_code == 200
    otp_1 = next(
        r["handover_otp"]
        for r in client.get("/api/dashboard", headers=headers_b).json()["my_requests"]
        if r["id"] == req_1
    )
    assert (
        client.post(
            f"/api/requests/{req_1}/confirm-handover",
            headers=headers_a,
            json={"otp": otp_1},
        ).status_code
        == 200
    )

    with ThreadPoolExecutor(max_workers=2) as pool:
        r1 = pool.submit(
            client.post,
            f"/api/requests/{req_1}/confirm-return",
            headers=headers_a,
            json={"return_condition": "GOOD"},
        )
        r2 = pool.submit(
            client.post,
            f"/api/requests/{req_1}/confirm-return",
            headers=headers_a,
            json={"return_condition": "GOOD"},
        )
        return_codes = sorted([r1.result().status_code, r2.result().status_code])

    assert return_codes[0] == 200
    assert return_codes[1] in (400, 409)
    # Aarav: 105 + 15 = 120 (credited once); Priya: 110 + 10 = 120 (credited once)
    assert client.get("/api/dashboard", headers=headers_a).json()["user"]["karma_score"] == 120
    assert client.get("/api/dashboard", headers=headers_b).json()["user"]["karma_score"] == 120
    assert (
        client.post(
            f"/api/requests/{req_1}/confirm-return",
            headers=headers_a,
            json={"return_condition": "GOOD"},
        ).status_code
        in (400, 409)
    )
    assert client.get("/api/dashboard", headers=headers_a).json()["user"]["karma_score"] == 120
    assert client.get("/api/dashboard", headers=headers_b).json()["user"]["karma_score"] == 120


def test_security_headers_and_cors_rejection(isolated_env):
    client, _ = isolated_env

    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.headers.get("x-content-type-options") == "nosniff"
    assert res.headers.get("x-frame-options") == "DENY"
    assert res.headers.get("referrer-policy") == "strict-origin-when-cross-origin"

    # Disallowed origin rejected on CORS preflight
    evil_preflight = client.options(
        "/api/items",
        headers={
            "Origin": "https://evil.example.com",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert evil_preflight.headers.get("access-control-allow-origin") is None

    # Allowed local origin accepted
    good_preflight = client.options(
        "/api/items",
        headers={
            "Origin": "http://localhost:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert (
        good_preflight.headers.get("access-control-allow-origin")
        == "http://localhost:5173"
    )
