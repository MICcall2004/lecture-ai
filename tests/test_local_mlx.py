"""Tests for lecture_ai.stt.base and lecture_ai.stt.local_mlx (mocked, no audio files)."""

from __future__ import annotations

import builtins
import sys
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

SRC_DIR = Path(__file__).resolve().parents[1] / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from lecture_ai.stt import base, local_mlx

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def test_base_interface_protocol_and_stub() -> None:
    assert isinstance(local_mlx, base.Transcriber)
    with pytest.raises(NotImplementedError):
        base.transcribe("nonexistent_lecture.m4a")


def test_load_glossary_parses_terms_and_ignores_comments() -> None:
    prompt = local_mlx.load_glossary(FIXTURES_DIR / "glossary_sample.txt")
    assert prompt == "Dijkstra's algorithm, Bellman-Ford, adjacency list, priority queue"


def test_load_glossary_none_and_empty(tmp_path: Path) -> None:
    assert local_mlx.load_glossary(None) is None

    empty_glossary = tmp_path / "empty.txt"
    empty_glossary.write_text("# comment only\n\n   \n", encoding="utf-8")
    assert local_mlx.load_glossary(empty_glossary) is None


def test_transcribe_passes_required_options_and_cleans_repeats(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, Any] = {}

    def fake_transcribe(audio: str, **kwargs: Any) -> dict[str, Any]:
        captured["audio"] = audio
        captured["kwargs"] = kwargs
        return {
            "language": "en",
            "text": "Hello class. Thank you. Thank you. Let's begin.",
            "segments": [
                {"id": 0, "start": 0.0, "end": 1.0, "text": " Hello class."},
                {"id": 1, "start": 1.0, "end": 2.0, "text": " Thank you."},
                {"id": 2, "start": 2.0, "end": 3.0, "text": " Thank you."},
                {"id": 3, "start": 3.0, "end": 4.0, "text": " Let's begin."},
            ],
        }

    monkeypatch.setattr(
        local_mlx, "mlx_whisper", SimpleNamespace(transcribe=fake_transcribe)
    )

    result = local_mlx.transcribe(Path("virtual/lecture01.m4a"))

    assert captured["audio"] == "virtual/lecture01.m4a"
    assert captured["kwargs"] == {
        "path_or_hf_repo": local_mlx.DEFAULT_MODEL,
        "language": "en",
        "condition_on_previous_text": False,
        "compression_ratio_threshold": 2.4,
    }
    assert result["text"] == "Hello class. Thank you. Let's begin."
    assert len(result["segments"]) == 3


def test_transcribe_uses_glossary_as_initial_prompt(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, Any] = {}

    def fake_transcribe(audio: str, **kwargs: Any) -> dict[str, Any]:
        captured["kwargs"] = kwargs
        return {"text": "Dijkstra's algorithm.", "segments": []}

    monkeypatch.setattr(
        local_mlx, "mlx_whisper", SimpleNamespace(transcribe=fake_transcribe)
    )

    result = local_mlx.transcribe(
        "virtual/lecture02.m4a",
        glossary_path=FIXTURES_DIR / "glossary_sample.txt",
    )

    assert (
        captured["kwargs"]["initial_prompt"]
        == "Dijkstra's algorithm, Bellman-Ford, adjacency list, priority queue"
    )
    assert result["text"] == "Dijkstra's algorithm."


def test_transcribe_explicit_initial_prompt_overrides_glossary(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    captured: dict[str, Any] = {}

    def fake_transcribe(audio: str, **kwargs: Any) -> dict[str, Any]:
        captured["kwargs"] = kwargs
        return {"text": "Custom prompt test.", "segments": []}

    monkeypatch.setattr(
        local_mlx, "mlx_whisper", SimpleNamespace(transcribe=fake_transcribe)
    )

    local_mlx.transcribe(
        "virtual/lecture03.m4a",
        glossary_path=FIXTURES_DIR / "glossary_sample.txt",
        initial_prompt="Custom Term",
    )

    assert captured["kwargs"]["initial_prompt"] == "Custom Term"


def test_transcribe_raises_clear_import_error_when_mlx_whisper_missing(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(local_mlx, "mlx_whisper", None)
    monkeypatch.delitem(sys.modules, "mlx_whisper", raising=False)

    real_import = builtins.__import__

    def fake_import(name: str, *args: Any, **kwargs: Any) -> Any:
        if name == "mlx_whisper":
            raise ImportError("No module named 'mlx_whisper'")
        return real_import(name, *args, **kwargs)

    monkeypatch.setattr(builtins, "__import__", fake_import)

    with pytest.raises(ImportError, match="mlx_whisper"):
        local_mlx.transcribe("virtual/lecture04.m4a")
