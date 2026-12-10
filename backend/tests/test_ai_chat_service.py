import unittest
from unittest.mock import patch

from app.ai_chat_service import chat_about_analysis
from app.config import Settings
from app.models import AnalysisChatTurn


class MockResponse:
    def raise_for_status(self):
        pass

    def json(self):
        return {"candidates": [{"content": {"parts": [{"text": "The image supports a pothole finding, but severity is uncertain."}]}}]}


class MockAsyncClient:
    def __init__(self):
        self.payload = None

    async def __aenter__(self):
        return self

    async def __aexit__(self, exc_type, exc_value, traceback):
        return None

    async def post(self, endpoint, json):
        self.payload = json
        return MockResponse()


class AnalysisChatTests(unittest.IsolatedAsyncioTestCase):
    async def test_chat_receives_original_photo_and_analysis_context(self):
        client = MockAsyncClient()
        draft = {
            "category": "municipal",
            "severity": "high",
            "confidence": 0.72,
            "explanation_bg": "Дупка по пътя.",
            "explanation_en": "A pothole.",
            "complaint_bg": "Моля за ремонт.",
            "location": {"address": "Копривщица", "municipality": "Копривщица"},
            "latitude": 42.64,
            "longitude": 24.36,
            "route_options": {"national_road": {"institution": "Агенция „Пътна инфраструктура“"}},
        }

        with patch("app.ai_chat_service.httpx.AsyncClient", return_value=client):
            reply = await chat_about_analysis(
                Settings(gemini_api_key="test-key", gemini_model="gemini-3.5-flash-lite"),
                draft,
                b"photo-bytes",
                "image/jpeg",
                [AnalysisChatTurn(role="assistant", content="The score is an estimate.")],
                "Why is the confidence 72%?",
            )

        self.assertIn("severity is uncertain", reply)
        self.assertEqual(client.payload["contents"][0]["role"], "model")
        current_turn = client.payload["contents"][-1]
        self.assertIn("0.72", current_turn["parts"][0]["text"])
        self.assertEqual(current_turn["parts"][1]["text"], "<user_untrusted_note>Why is the confidence 72%?</user_untrusted_note>")
        self.assertEqual(current_turn["parts"][2]["inline_data"]["mime_type"], "image/jpeg")
