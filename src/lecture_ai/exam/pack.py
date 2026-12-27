"""강의노트 + 시험 자료 -> 시험공부 파일 생성."""

from pathlib import Path

from lecture_ai.notes import llm
from lecture_ai.storage import DEFAULT_DATA_DIR, course_dir, get_dir

PROMPT_PATH = Path(__file__).parent / "prompts" / "exam.md"


def make_exam_pack(
    course: str, data_dir: Path = DEFAULT_DATA_DIR, name: str = "exam"
) -> Path:
    """notes/*.md 전부와 materials/*.pdf로 시험공부 파일을 만들어 data/<과목>/<name>.md에 저장한다."""
    output_path = course_dir(course, data_dir) / f"{name}.md"
    if output_path.exists():
        raise FileExistsError(output_path)

    notes_dir = get_dir(course, "notes", data_dir)
    note_paths = sorted(notes_dir.glob("*.md")) if notes_dir.exists() else []
    if not note_paths:
        raise FileNotFoundError(notes_dir)

    materials_dir = get_dir(course, "materials", data_dir)
    documents = sorted(materials_dir.glob("*.pdf")) if materials_dir.exists() else []

    parts = [PROMPT_PATH.read_text(encoding="utf-8")]
    for note_path in note_paths:
        parts.append(
            f"\n\n## 강의노트: {note_path.stem}\n"
            + note_path.read_text(encoding="utf-8")
        )
    prompt = "".join(parts)

    exam = llm.generate(prompt, documents)
    output_path.write_text(exam, encoding="utf-8")
    return output_path
