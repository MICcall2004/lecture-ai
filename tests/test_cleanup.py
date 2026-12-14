"""Tests for lecture_ai.stt.cleanup.drop_repeats."""

from __future__ import annotations

import copy
import sys
from pathlib import Path

import pytest

SRC_DIR = Path(__file__).resolve().parents[1] / "src"
if str(SRC_DIR) not in sys.path:
    sys.path.insert(0, str(SRC_DIR))

from lecture_ai.stt.cleanup import drop_repeats

FIXTURES_DIR = Path(__file__).resolve().parent / "fixtures"


def test_drop_repeats_consecutive_sentences_in_text() -> None:
    text = "Welcome to class. Thank you. Thank you. Thank you. Today we cover trees."
    assert drop_repeats(text) == "Welcome to class. Thank you. Today we cover trees."


def test_drop_repeats_case_and_whitespace_insensitive() -> None:
    text = "Hello world.   hello   world.  HELLO WORLD. Next topic!"
    assert drop_repeats(text) == "Hello world. Next topic!"


def test_drop_repeats_exclamation_and_question_marks() -> None:
    text = "Wait! Wait! Really? Really? Okay."
    assert drop_repeats(text) == "Wait! Really? Okay."


def test_drop_repeats_preserves_non_consecutive_repeats() -> None:
    text = "Any questions? Let's continue. Any questions?"
    assert drop_repeats(text) == text


def test_drop_repeats_multiline_fixture() -> None:
    raw = (FIXTURES_DIR / "hallucination_sample.txt").read_text(encoding="utf-8")
    cleaned = drop_repeats(raw)
    expected = "\n".join(
        [
            "Welcome to Algorithms 101. Today we will study Dijkstra's algorithm.",
            "Thank you.",
            "First, let's review priority queues. Priority queues support extract-min in logarithmic time.",
            "Any questions?",
            "Great, let's move on to shortest paths.",
        ]
    )
    assert cleaned == expected


def test_drop_repeats_max_repeats_option() -> None:
    text = "Yes. Yes. Yes. Yes. Done."
    assert drop_repeats(text, max_repeats=2) == "Yes. Yes. Done."


def test_drop_repeats_invalid_max_repeats() -> None:
    with pytest.raises(ValueError, match="max_repeats"):
        drop_repeats("Hello.", max_repeats=0)


def test_drop_repeats_empty_and_whitespace() -> None:
    assert drop_repeats("") == ""
    assert drop_repeats("   ") == "   "
    assert drop_repeats([]) == []


def test_drop_repeats_list_of_strings() -> None:
    items = ["Intro.", "Thank you.", " thank you. ", "Summary."]
    assert drop_repeats(items) == ["Intro.", "Thank you.", "Summary."]


def test_drop_repeats_segments_pure_and_deduped() -> None:
    segments = [
        {"id": 0, "start": 0.0, "end": 2.0, "text": " Welcome to class."},
        {"id": 1, "start": 2.0, "end": 4.0, "text": " Thank you. Thank you."},
        {"id": 2, "start": 4.0, "end": 6.0, "text": " thank you."},
        {"id": 3, "start": 6.0, "end": 8.0, "text": "   "},
        {"id": 4, "start": 8.0, "end": 10.0, "text": " Next slide."},
    ]
    original = copy.deepcopy(segments)

    cleaned = drop_repeats(segments)

    assert segments == original  # pure function: no mutation
    assert [seg["text"] for seg in cleaned] == [
        "Welcome to class.",
        "Thank you.",
        "Next slide.",
    ]
    assert [seg["id"] for seg in cleaned] == [0, 1, 4]


def test_drop_repeats_whisper_result_dict() -> None:
    raw_result = {
        "text": "Intro. Thank you. Thank you. End.",
        "language": "en",
        "segments": [
            {"id": 0, "start": 0.0, "end": 1.0, "text": " Intro."},
            {"id": 1, "start": 1.0, "end": 2.0, "text": " Thank you."},
            {"id": 2, "start": 2.0, "end": 3.0, "text": " Thank you."},
            {"id": 3, "start": 3.0, "end": 4.0, "text": " End."},
        ],
    }
    original = copy.deepcopy(raw_result)

    cleaned = drop_repeats(raw_result)

    assert raw_result == original  # pure function: no mutation
    assert cleaned["language"] == "en"
    assert len(cleaned["segments"]) == 3
    assert cleaned["text"] == "Intro. Thank you. End."


def test_drop_repeats_dict_without_segments() -> None:
    raw_result = {"text": "Loop. Loop. Loop. Done.", "language": "en"}
    cleaned = drop_repeats(raw_result)
    assert cleaned == {"text": "Loop. Done.", "language": "en"}


def test_drop_repeats_invalid_types() -> None:
    with pytest.raises(TypeError):
        drop_repeats(123)  # type: ignore[arg-type]
    with pytest.raises(TypeError):
        drop_repeats(["ok", {"text": "mixed"}])  # type: ignore[arg-type]
