"""notes/generate.py 테스트."""

import json
from pathlib import Path

import pytest

from lecture_ai.notes import generate, llm


def _write_transcript(
    data_dir: Path,
    course: str,
    name: str,
    text: str,
    segments: list[dict] | None = None,
) -> None:
    transcripts_dir = data_dir / course / "transcripts"
    transcripts_dir.mkdir(parents=True, exist_ok=True)
    if segments is None:
        segments = [{"start": 0, "text": text}]
    (transcripts_dir / f"{name}.json").write_text(
        json.dumps({"text": text, "segments": segments}),
        encoding="utf-8",
    )


def test_make_notes_saves_markdown_and_returns_path(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_transcript(data_dir, "eng", "test", "Hello lecture")
    monkeypatch.setattr(llm, "generate", lambda prompt, documents: "# 강의노트\n내용")

    output_path = generate.make_notes("eng", "test", data_dir=data_dir)

    expected_path = data_dir / "eng" / "notes" / "test.md"
    assert output_path == expected_path
    assert expected_path.exists()
    assert expected_path.read_text(encoding="utf-8") == "# 강의노트\n내용"


def test_make_notes_builds_prompt_with_template_and_transcript(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    transcript_text = "Today we discuss cognitive debt."
    _write_transcript(
        data_dir,
        "eng",
        "test",
        transcript_text,
        segments=[{"start": 75, "text": transcript_text}],
    )
    captured: dict[str, object] = {}

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        captured["prompt"] = prompt
        return "note"

    monkeypatch.setattr(llm, "generate", fake_generate)

    generate.make_notes("eng", "test", data_dir=data_dir)

    prompt = captured["prompt"]
    assert isinstance(prompt, str)
    assert generate.PROMPT_PATH.read_text(encoding="utf-8") in prompt
    assert f"[01:15] {transcript_text}" in prompt


def test_make_notes_passes_sorted_pdfs_or_empty_when_no_materials(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_transcript(data_dir, "eng", "test", "Hello")
    received: list[list[Path]] = []

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        received.append(documents)
        return "note"

    monkeypatch.setattr(llm, "generate", fake_generate)

    generate.make_notes("eng", "test", data_dir=data_dir)
    assert received[-1] == []

    (data_dir / "eng" / "notes" / "test.md").unlink()
    materials_dir = data_dir / "eng" / "materials"
    materials_dir.mkdir(parents=True)
    b_pdf = materials_dir / "b.pdf"
    a_pdf = materials_dir / "a.pdf"
    b_pdf.write_bytes(b"%PDF-b")
    a_pdf.write_bytes(b"%PDF-a")

    generate.make_notes("eng", "test", data_dir=data_dir)
    assert received[-1] == [a_pdf, b_pdf]


def test_make_notes_passes_uppercase_pdf_to_llm(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_transcript(data_dir, "eng", "test", "Hello")
    materials_dir = data_dir / "eng" / "materials"
    materials_dir.mkdir(parents=True)
    slides_pdf = materials_dir / "Slides.PDF"
    slides_pdf.write_bytes(b"%PDF-slides")
    received: list[list[Path]] = []

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        received.append(documents)
        return "note"

    monkeypatch.setattr(llm, "generate", fake_generate)

    generate.make_notes("eng", "test", data_dir=data_dir)

    assert received == [[slides_pdf]]


def test_make_notes_raises_when_output_exists(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_transcript(data_dir, "eng", "test", "Hello")
    notes_dir = data_dir / "eng" / "notes"
    notes_dir.mkdir(parents=True)
    existing_file = notes_dir / "test.md"
    existing_file.write_text("existing note", encoding="utf-8")

    called = False

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        nonlocal called
        called = True
        return "new note"

    monkeypatch.setattr(llm, "generate", fake_generate)

    with pytest.raises(FileExistsError):
        generate.make_notes("eng", "test", data_dir=data_dir)

    assert existing_file.read_text(encoding="utf-8") == "existing note"
    assert not called


def test_make_notes_can_retry_after_save_failure(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_transcript(data_dir, "eng", "test", "Hello lecture")
    monkeypatch.setattr(llm, "generate", lambda prompt, documents: "# 강의노트\n내용")
    original_replace = Path.replace

    def fail_replace(self: Path, target: Path) -> Path:
        raise OSError("disk full")

    monkeypatch.setattr(Path, "replace", fail_replace)

    with pytest.raises(OSError, match="disk full"):
        generate.make_notes("eng", "test", data_dir=data_dir)

    notes_dir = data_dir / "eng" / "notes"
    assert not (notes_dir / "test.md").exists()
    assert list(notes_dir.iterdir()) == []

    monkeypatch.setattr(Path, "replace", original_replace)
    output_path = generate.make_notes("eng", "test", data_dir=data_dir)

    assert output_path == notes_dir / "test.md"
    assert output_path.read_text(encoding="utf-8") == "# 강의노트\n내용"


def test_prompt_keeps_first_line_title_rule():
    lines = generate.PROMPT_PATH.read_text(encoding="utf-8").splitlines()
    assert any("첫 줄" in line and "`# " in line for line in lines)


@pytest.mark.parametrize(
    ("segments", "expected"),
    [
        ([{"start": 75, "text": "문장"}], "[01:15] 문장"),
        ([{"start": 3723, "text": "문장"}], "[1:02:03] 문장"),
        ([], ""),
    ],
)
def test_format_transcript(segments: list[dict], expected: str):
    assert generate.format_transcript(segments) == expected


@pytest.mark.parametrize(
    ("markdown", "expected"),
    [
        ("# 강화학습 기초\n내용", "강화학습 기초"),
        ("\n\n#  제목  \n", "제목"),
        ("## 소제목\n# 제목", None),
        ("본문만 있음", None),
        ("", None),
    ],
)
def test_note_title(markdown: str, expected: str | None):
    assert generate.note_title(markdown) == expected
