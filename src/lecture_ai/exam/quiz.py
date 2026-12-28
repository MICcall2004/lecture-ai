"""강의노트와 강의자료 PDF로 객관식 모의시험 문제를 생성한다."""

import json
import random
import sys
from pathlib import Path

from lecture_ai.notes import llm

QUESTION_COUNT = 20
PROMPT_PATH = Path(__file__).parent / "prompts" / "quiz.md"
QUIZ_SCHEMA = {
    "type": "array",
    "items": {
        "type": "object",
        "properties": {
            "question": {"type": "string"},
            "options": {"type": "array", "items": {"type": "string"}, "minItems": 4, "maxItems": 4},
            "answer": {"type": "integer"},
            "explanation": {"type": "string"},
        },
        "required": ["question", "options", "answer", "explanation"],
    },
}


def _valid_item(item: object) -> dict | None:
    if not isinstance(item, dict):
        return None
    question, options = item.get("question"), item.get("options")
    answer, explanation = item.get("answer"), item.get("explanation")
    if not isinstance(question, str) or not question.strip():
        return None
    if not isinstance(options, list) or len(options) != 4:
        return None
    if any(not isinstance(o, str) or not o.strip() for o in options) or len({o.strip() for o in options}) != 4:
        return None
    if isinstance(answer, bool) or not isinstance(answer, int) or not 0 <= answer <= 3:
        return None
    if not isinstance(explanation, str):
        return None
    return {"question": question, "options": list(options), "answer": answer, "explanation": explanation}


def parse_quiz(text: str) -> list[dict]:
    """JSON 배열에서 유효한 4지선다 문항을 앞에서부터 최대 20개 추출한다."""
    try:
        data = json.loads(text)
    except (TypeError, ValueError):
        return []
    if not isinstance(data, list):
        return []
    items = [parsed for raw in data if (parsed := _valid_item(raw)) is not None]
    return items[:QUESTION_COUNT]


def _shuffle_options(item: dict) -> dict:
    options = list(item["options"])
    correct = options[item["answer"]]
    random.shuffle(options)
    return {**item, "options": options, "answer": options.index(correct)}


def make_quiz(notes: str, documents: list[Path], quiz_path: Path) -> None:
    """강의노트와 PDF로 모의시험 문항을 생성해 JSON 파일로 저장한다."""
    try:
        prompt = PROMPT_PATH.read_text(encoding="utf-8") + notes
        raw = llm.generate_json(prompt, documents, QUIZ_SCHEMA)
        items = [_shuffle_options(item) for item in parse_quiz(raw)]
        if not items:
            return
        quiz_path.parent.mkdir(parents=True, exist_ok=True)
        quiz_path.write_text(json.dumps(items, ensure_ascii=False, indent=2), encoding="utf-8")
    except Exception as exc:
        reason = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
        print(f"모의시험 생성 실패: {reason}", file=sys.stderr)
