"""테스트에서 실제 Gemini API 키가 읽히지 않도록 막는다."""

import pytest


@pytest.fixture(autouse=True)
def _clear_gemini_api_keys(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.delenv("GOOGLE_API_KEY", raising=False)
