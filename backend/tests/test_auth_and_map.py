import hashlib
import unittest
from datetime import datetime, timezone
from unittest.mock import patch

from fastapi import HTTPException
from starlette.requests import Request

from app.config import Settings
from app.main import password_login, public_map_reports, report_history
from app.models import PasswordLoginRequest


class MemoryRedis:
    def __init__(self):
        self.values = {}
        self.expirations = {}

    async def eval(self, _script, _key_count, key, seconds):
        count = self.values.get(key, 0) + 1
        self.values[key] = count
        self.expirations.setdefault(key, seconds)
        return count

    async def ttl(self, key):
        return self.expirations.get(key, -2)

    async def set(self, key, value, ex):
        self.values[key] = value
        self.expirations[key] = ex

    async def delete(self, *keys):
        for key in keys:
            self.values.pop(key, None)
            self.expirations.pop(key, None)


class AuthResponse:
    def __init__(self, status_code, body):
        self.status_code = status_code
        self.body = body

    def json(self):
        return self.body


class MockAuthClient:
    response = None

    def __init__(self, *args, **kwargs):
        pass

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_value, traceback):
        return None

    async def post(self, url, headers, json):
        return self.response

    async def get(self, url, headers):
        return self.response


def make_request():
    return Request({
        "type": "http",
        "method": "POST",
        "path": "/api/v1/auth/password",
        "headers": [],
        "client": ("127.0.0.1", 1234),
    })


class AuthAndMapTests(unittest.IsolatedAsyncioTestCase):
    async def test_password_login_locks_after_three_wrong_passwords(self):
        redis = MemoryRedis()
        MockAuthClient.response = AuthResponse(
            400,
            {"code": "invalid_credentials", "msg": "Invalid login credentials"},
        )
        payload = PasswordLoginRequest(email="citizen@example.com", password="wrongpass123")
        settings = Settings(supabase_url="https://project.supabase.co", supabase_anon_key="anon")

        with patch("app.main.httpx.AsyncClient", MockAuthClient):
            for expected_status in (401, 401, 429):
                with self.assertRaises(HTTPException) as raised:
                    await password_login(payload, make_request(), redis, settings)
                self.assertEqual(raised.exception.status_code, expected_status)

        lock_key = "auth:password:lock:"
        self.assertTrue(any(key.startswith(lock_key) for key in redis.values))
        self.assertEqual(settings.auth_password_lockout_seconds, 900)

    async def test_public_map_query_is_rolling_and_returns_only_public_fields(self):
        created_at = datetime.now(timezone.utc)

        class FakeDatabase:
            query = ""

            async def fetch(self, query):
                self.query = query
                return [{
                    "category": "municipal",
                    "severity": "high",
                    "status": "Dispatched",
                    "municipality": "Община Копривщица",
                    "latitude": 42.64,
                    "longitude": 24.36,
                    "created_at": created_at,
                }]

        db = FakeDatabase()
        reports = await public_map_reports(make_request(), db, MemoryRedis())
        sql = " ".join(db.query.lower().split())

        self.assertIn("created_at >= now() - interval '24 hours'", sql)
        self.assertIn("round(latitude::numeric, 2)", sql)
        self.assertEqual(len(reports), 1)
        self.assertEqual(reports[0].latitude, 42.64)
        self.assertEqual(set(reports[0].model_dump()), {
            "category",
            "severity",
            "status",
            "municipality",
            "latitude",
            "longitude",
            "created_at",
        })

    async def test_public_map_rate_limits_repeated_requests_from_one_ip(self):
        redis = MemoryRedis()
        ip_hash = hashlib.sha256(b"127.0.0.1").hexdigest()
        rate_key = f"rate:public-map:{ip_hash}"
        redis.values[rate_key] = 60
        redis.expirations[rate_key] = 30

        with self.assertRaises(HTTPException) as raised:
            await public_map_reports(make_request(), object(), redis)

        self.assertEqual(raised.exception.status_code, 429)

    async def test_account_history_is_scoped_to_the_verified_supabase_user_id(self):
        user_id = "7da08e88-9a9f-45c2-aea0-cbf847d1c7d8"
        MockAuthClient.response = AuthResponse(200, {"id": user_id, "email": "Citizen@example.com"})

        class FakeDatabase:
            query = ""
            user_id = None

            async def fetch(self, query, user_id):
                self.query = query
                self.user_id = user_id
                return []

        db = FakeDatabase()
        settings = Settings(supabase_url="https://project.supabase.co", supabase_anon_key="anon")
        with patch("app.main.httpx.AsyncClient", MockAuthClient):
            reports = await report_history("Bearer session-token", db, settings)

        self.assertEqual(reports, [])
        self.assertIn("submitter_id=$1", db.query)
        self.assertNotIn("lower(email)", db.query)
        self.assertEqual(str(db.user_id), user_id)


if __name__ == "__main__":
    unittest.main()
