"""녹취록 -> 강의노트 생성 (LLM)."""

import json
from pathlib import Path

from lecture_ai.notes import llm
from lecture_ai.storage import DEFAULT_DATA_DIR, get_dir

PROMPT_PATH = Path(__file__).parent / "prompts" / "notes.md"


def make_notes(course: str, name: str, data_dir: Path = DEFAULT_DATA_DIR) -> Path:
    """transcripts/<name>.json과 materials/*.pdf로 노트를 만들어 notes/<name>.md에 저장한다."""
    output_path = get_dir(course, "notes", data_dir, create=True) / f"{name}.md"
    if output_path.exists():
        raise FileExistsError(output_path)

    transcript_path = get_dir(course, "transcripts", data_dir) / f"{name}.json"
    transcript = json.loads(transcript_path.read_text(encoding="utf-8"))

    materials_dir = get_dir(course, "materials", data_dir)
    documents = sorted(materials_dir.glob("*.pdf")) if materials_dir.exists() else []

    prompt = PROMPT_PATH.read_text(encoding="utf-8") + "\n\n## 녹취록\n" + transcript["text"]
    note = llm.generate(prompt, documents)
    output_path.write_text(note, encoding="utf-8")
    return output_path


def note_title(markdown: str) -> str | None:
    """노트의 첫 번째 비어 있지 않은 줄이 `# 제목`이면 제목을, 아니면 None을 반환한다."""
    for line in markdown.splitlines():
        stripped = line.strip()
        if not stripped:
            continue
        if stripped.startswith("# "):
            return stripped[2:].strip()
        return None
    return None
