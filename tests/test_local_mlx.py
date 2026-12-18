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
            "text": "Hi. Thank you. Thank you. Bye.",
            "segments": [
                {"start": 0.0, "end": 1.0, "text": "Hi."},
                {"start": 1.0, "end": 2.0, "text": "Thank you."},
                {"start": 2.0, "end": 3.0, "text": "Thank you."},
                {"start": 3.0, "end": 4.0, "text": "Bye."},
            ],
        }

    monkeypatch.setitem(sys.modules, "mlx_whisper", SimpleNamespace(transcribe=fake_transcribe))

    result = transcribe(Path("lecture.m4a"))

    assert captured["audio"] == "lecture.m4a"
    assert captured["kwargs"]["language"] == "en"
    assert captured["kwargs"]["condition_on_previous_text"] is False
    assert captured["kwargs"]["compression_ratio_threshold"] == 2.4
    assert "initial_prompt" not in captured["kwargs"]
    assert [seg["text"] for seg in result["segments"]] == ["Hi.", "Thank you.", "Bye."]
    assert result["text"] == "Hi. Thank you. Bye."


def test_transcribe_loads_glossary_as_initial_prompt(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    glossary = tmp_path / "glossary.txt"
    glossary.write_text("# 주석\nWhisper\n\nTokenizer", encoding="utf-8")
    captured = {}

    def fake_transcribe(audio: str, **kwargs) -> dict:
        captured["kwargs"] = kwargs
        return {
            "text": "Whisper Tokenizer",
            "segments": [{"start": 0.0, "end": 1.0, "text": "Whisper Tokenizer"}],
        }

    monkeypatch.setitem(sys.modules, "mlx_whisper", SimpleNamespace(transcribe=fake_transcribe))

    transcribe("lecture.m4a", glossary_path=glossary)

    assert captured["kwargs"]["initial_prompt"] == "Whisper, Tokenizer"
