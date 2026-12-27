"""drop_repeats 테스트."""

import copy

import pytest

from lecture_ai.stt.cleanup import drop_repeats


def test_drop_repeats_removes_consecutive_duplicates() -> None:
    raw = {
        "text": "Hi. Thank you. thank you.  Bye.",
        "segments": [
            {"start": 0.0, "end": 1.0, "text": "Hi."},
            {"start": 1.0, "end": 2.0, "text": "Thank you."},
            {"start": 2.0, "end": 3.0, "text": "thank you. "},
            {"start": 3.0, "end": 4.0, "text": "Bye."},
        ],
    }

    result = drop_repeats(raw)

    assert [seg["text"] for seg in result["segments"]] == ["Hi.", "Thank you.", "Bye."]
    assert result["text"] == "Hi. Thank you. Bye."


def test_drop_repeats_keeps_non_consecutive_repeats() -> None:
    raw = {
        "text": "A. B. A.",
        "segments": [
            {"start": 0.0, "end": 1.0, "text": "A."},
            {"start": 1.0, "end": 2.0, "text": "B."},
            {"start": 2.0, "end": 3.0, "text": "A."},
        ],
    }

    result = drop_repeats(raw)

    assert [seg["text"] for seg in result["segments"]] == ["A.", "B.", "A."]
    assert result["text"] == "A. B. A."


def test_drop_repeats_does_not_mutate_input() -> None:
    raw = {
        "text": "Hi. Hi.",
        "segments": [
            {"start": 0.0, "end": 1.0, "text": "Hi."},
            {"start": 1.0, "end": 2.0, "text": "Hi."},
        ],
    }
    snapshot = copy.deepcopy(raw)

    drop_repeats(raw)

    assert raw == snapshot


def test_drop_repeats_collapses_repeated_sentences_inside_segment() -> None:
    raw = {
        "text": " Hi. Hi. Hi. Hi. Bye.",
        "segments": [
            {"start": 0.0, "end": 1.0, "text": " Hi. Hi. Hi."},
            {"start": 1.0, "end": 2.0, "text": " Hi."},
            {"start": 2.0, "end": 3.0, "text": " Bye."},
        ],
    }

    result = drop_repeats(raw)

    assert [seg["text"] for seg in result["segments"]] == [" Hi.", " Bye."]
    assert result["text"] == "Hi. Bye."


def test_drop_repeats_keeps_non_consecutive_sentences_inside_segment() -> None:
    raw = {
        "text": " Yes. No. Yes.",
        "segments": [{"start": 0.0, "end": 1.0, "text": " Yes. No. Yes."}],
    }

    result = drop_repeats(raw)

    assert result["segments"][0]["text"] == " Yes. No. Yes."
    assert result["text"] == "Yes. No. Yes."


@pytest.mark.parametrize(
    ("start", "text", "expected"),
    [
        (16.0, " you", [" Goodbye."]),
        (21.0, " Thank you.", [" Goodbye."]),
        (1.0, " Thank you.", [" Goodbye.", " Thank you."]),
        (16.0, " See you next week.", [" Goodbye.", " See you next week."]),
    ],
)
def test_drop_repeats_removes_short_last_segment_after_long_gap(
    start: float, text: str, expected: list[str]
) -> None:
    raw = {
        "text": f" Goodbye.{text}",
        "segments": [
            {"start": 0.0, "end": 1.0, "text": " Goodbye."},
            {"start": start, "end": start + 1.0, "text": text},
        ],
    }

    result = drop_repeats(raw)

    assert [seg["text"] for seg in result["segments"]] == expected
    assert result["text"] == " ".join(t.strip() for t in expected)


def test_drop_repeats_keeps_short_middle_segment_after_long_gap() -> None:
    raw = {
        "text": " Hi. Okay. Bye.",
        "segments": [
            {"start": 0.0, "end": 1.0, "text": " Hi."},
            {"start": 21.0, "end": 22.0, "text": " Okay."},
            {"start": 22.0, "end": 23.0, "text": " Bye."},
        ],
    }

    result = drop_repeats(raw)

    assert [seg["text"] for seg in result["segments"]] == [" Hi.", " Okay.", " Bye."]


def test_drop_repeats_measures_gap_from_removed_repeat() -> None:
    raw = {
        "text": " Okay. Okay. Bye.",
        "segments": [
            {"start": 0.0, "end": 1.0, "text": " Okay."},
            {"start": 1.0, "end": 20.0, "text": " Okay."},
            {"start": 20.0, "end": 21.0, "text": " Bye."},
        ],
    }

    result = drop_repeats(raw)

    assert [seg["text"] for seg in result["segments"]] == [" Okay.", " Bye."]
