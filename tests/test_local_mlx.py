"""local_mlx.transcribe 테스트."""

import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from lecture_ai.stt.local_mlx import transcribe


def test_transcribe_passes_options_and_drops_repeats(monkeypatch: pytest.MonkeyPatch) -> None:
    captured = {}

    def fake_transcribe(audio: str, **kwargs) -> dict:
        captured["audio"] = audio
        captured["kwargs"] = kwargs
        return {
            "text": "Hi. Hi.",
            "segments": [{"start": 0.0, "end": 1.0, "text": "Hi. Hi."}],
        }

    monkeypatch.setitem(sys.modules, "mlx_whisper", SimpleNamespace(transcribe=fake_transcribe))

    result = transcribe(Path("lecture.m4a"))

    assert captured["audio"] == "lecture.m4a"
    assert captured["kwargs"]["language"] == "en"
    assert captured["kwargs"]["condition_on_previous_text"] is False
    assert captured["kwargs"]["compression_ratio_threshold"] == 2.4
    assert result["text"] == "Hi."
