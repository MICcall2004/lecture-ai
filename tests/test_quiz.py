"""exam/quiz.py 테스트."""

import json
import random
from pathlib import Path

import pytest

from lecture_ai.exam import quiz
from lecture_ai.notes import llm


def _item(idx: int, answer: int = 1) -> dict[str, object]:
    return {
        "question": f"질문 {idx}",
        "options": [f"보기A-{idx}", f"보기B-{idx}", f"보기C-{idx}", f"보기D-{idx}"],
        "answer": answer,
        "explanation": f"해설 {idx}",
    }


def test_parse_quiz_drops_invalid_items_and_caps_at_question_count() -> None:
    invalid_items = [
        "not-a-dict",
        {**_item(0), "question": ""},
        {**_item(0), "question": "   "},
        {**_item(0), "options": ["가", "나", "다"]},
        {**_item(0), "options": ["가", "나", "다", "라", "마"]},
        {**_item(0), "options": ["가", "가", "다", "라"]},
        {**_item(0), "options": ["가", " ", "다", "라"]},
        {**_item(0), "answer": -1},
        {**_item(0), "answer": 4},
        {**_item(0), "answer": True},
        {**_item(0), "answer": False},
        {**_item(0), "answer": "1"},
        {**_item(0), "explanation": None},
    ]
    valid_items = [_item(i) for i in range(1, 25)]
    payload = [valid_items[0], *invalid_items, *valid_items[1:]]

    parsed = quiz.parse_quiz(json.dumps(payload, ensure_ascii=False))

    assert len(parsed) == quiz.QUESTION_COUNT
    assert [item["question"] for item in parsed] == [f"질문 {i}" for i in range(1, 21)]


@pytest.mark.parametrize("raw", ["not json", "{}", "123", "null"])
def test_parse_quiz_returns_empty_for_non_array_or_invalid_json(raw: str) -> None:
    assert quiz.parse_quiz(raw) == []


def test_make_quiz_shuffles_options_preserves_answer_and_saves_utf8(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pdf_path = tmp_path / "lec.pdf"
    pdf_path.write_bytes(b"%PDF")
    source_items = [_item(1, answer=0), _item(2, answer=2)]
    captured: dict[str, object] = {}

    def fake_generate_json(
        prompt: str, documents: list[Path], schema: dict[str, object]
    ) -> str:
        captured["prompt"] = prompt
        captured["documents"] = documents
        captured["schema"] = schema
        return json.dumps(source_items, ensure_ascii=False)

    monkeypatch.setattr(llm, "generate_json", fake_generate_json)
    monkeypatch.setattr(random, "shuffle", lambda seq: seq.reverse())

    quiz_path = tmp_path / "exam_quizzes" / "exam.json"
    quiz.make_quiz("\n\n## 강의노트: a\n내용", [pdf_path], quiz_path)

    assert captured["prompt"] == quiz.PROMPT_PATH.read_text(encoding="utf-8") + "\n\n## 강의노트: a\n내용"
    assert captured["documents"] == [pdf_path]
    assert captured["schema"] == quiz.QUIZ_SCHEMA

    raw_text = quiz_path.read_text(encoding="utf-8")
    assert "질문 1" in raw_text
    saved = json.loads(raw_text)
    assert len(saved) == 2
    for original, item in zip(source_items, saved, strict=True):
        assert item["options"] == list(reversed(original["options"]))
        assert item["options"][item["answer"]] == original["options"][original["answer"]]


def test_make_quiz_skips_saving_when_no_valid_items(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(llm, "generate_json", lambda prompt, documents, schema: "[]")
    quiz_path = tmp_path / "exam_quizzes" / "exam.json"

    quiz.make_quiz("노트", [], quiz_path)

    assert not quiz_path.exists()


def test_make_quiz_logs_one_line_to_stderr_on_error(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    def fail_generate_json(
        prompt: str, documents: list[Path], schema: dict[str, object]
    ) -> str:
        raise RuntimeError("boom\nsecond line")

    monkeypatch.setattr(llm, "generate_json", fail_generate_json)
    quiz_path = tmp_path / "exam_quizzes" / "exam.json"

    quiz.make_quiz("노트", [], quiz_path)

    assert not quiz_path.exists()
    stderr_lines = capsys.readouterr().err.strip().splitlines()
    assert len(stderr_lines) == 1
    assert "boom" in stderr_lines[0]
