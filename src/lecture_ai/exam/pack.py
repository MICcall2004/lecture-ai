"""강의노트 + 시험 자료 -> 시험공부 파일 생성."""

import re
import sys
from pathlib import Path

from lecture_ai.exam import quiz
from lecture_ai.notes import llm
from lecture_ai.storage import (
    DEFAULT_DATA_DIR,
    course_dir,
    get_dir,
    list_pdfs,
    write_text_atomic,
)

PROMPT_PATH = Path(__file__).parent / "prompts" / "exam.md"
IMAGE_PROMPT_PATH = Path(__file__).parent / "prompts" / "image.md"
MAX_IMAGES = 3
IMAGE_TAG_RE = re.compile(r"^[ \t]*\[\[그림:([^|\n]+)\|(.+)\]\][ \t]*$", re.MULTILINE)
LEFTOVER_TAG_RE = re.compile(r"\[\[그림:.*?\]\]")


def add_images(markdown: str, image_dir: Path) -> str:
    """마크다운의 그림 표시를 생성된 그림 링크와 캡션으로 바꾼다."""
    image_prefix = IMAGE_PROMPT_PATH.read_text(encoding="utf-8").strip()
    count = 0

    def replace(match: re.Match[str]) -> str:
        nonlocal count
        caption = match.group(1).strip()
        description = match.group(2).strip()
        if not caption or not description:
            return ""
        count += 1
        if count > MAX_IMAGES:
            return ""
        try:
            image_bytes = llm.generate_image(f"{image_prefix}\n{description}")
            image_dir.mkdir(parents=True, exist_ok=True)
            (image_dir / f"{count}.jpg").write_bytes(image_bytes)
        except Exception as exc:
            reason = str(exc).splitlines()[0] if str(exc) else type(exc).__name__
            print(f"그림 생성 실패 ({count}): {reason}", file=sys.stderr)
            return ""
        return (
            f"\n![{caption}](exam_images/{image_dir.name}/{count}.jpg)\n\n"
            f"{caption} (AI 생성 그림)\n"
        )

    result = IMAGE_TAG_RE.sub(replace, markdown)
    result = LEFTOVER_TAG_RE.sub("", result)
    if result != markdown:
        result = re.sub(r"\n{3,}", "\n\n", result)
    return result


def make_exam_pack(
    course: str, data_dir: Path = DEFAULT_DATA_DIR, name: str = "exam"
) -> Path:
    """notes/*.md 전부와 materials/*.pdf로 시험공부 파일을 만들어 data/<과목>/<name>.md에 저장한다."""
    course_path = course_dir(course, data_dir)
    output_path = course_path / f"{name}.md"
    if output_path.exists():
        raise FileExistsError(output_path)

    notes_dir = get_dir(course, "notes", data_dir)
    note_paths = sorted(notes_dir.glob("*.md")) if notes_dir.exists() else []
    if not note_paths:
        raise FileNotFoundError(notes_dir)

    materials_dir = get_dir(course, "materials", data_dir)
    documents = list_pdfs(materials_dir)

    notes = "".join(
        f"\n\n## 강의노트: {note_path.stem}\n" + note_path.read_text(encoding="utf-8")
        for note_path in note_paths
    )
    prompt = PROMPT_PATH.read_text(encoding="utf-8") + notes

    exam = add_images(
        llm.generate(prompt, documents),
        course_path / "exam_images" / name,
    )
    quiz.make_quiz(notes, documents, course_path / "exam_quizzes" / f"{name}.json")
    write_text_atomic(output_path, exam)
    return output_path
