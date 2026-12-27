"""exam/pack.py 테스트."""

from pathlib import Path

import pytest

from lecture_ai.exam import pack
from lecture_ai.notes import llm


def _write_note(data_dir: Path, course: str, name: str, content: str) -> None:
    notes_dir = data_dir / course / "notes"
    notes_dir.mkdir(parents=True, exist_ok=True)
    (notes_dir / f"{name}.md").write_text(content, encoding="utf-8")


def test_make_exam_pack_saves_markdown_and_returns_path(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "첫 번째 강의노트")
    monkeypatch.setattr(llm, "generate", lambda prompt, documents: "# 시험공부\n요약")

    output_path = pack.make_exam_pack("eng", data_dir=data_dir)

    expected_path = data_dir / "eng" / "exam.md"
    assert output_path == expected_path
    assert expected_path.exists()
    assert expected_path.read_text(encoding="utf-8") == "# 시험공부\n요약"


def test_make_exam_pack_builds_prompt_with_template_and_sorted_notes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "b", "노트 B 내용")
    _write_note(data_dir, "eng", "a", "노트 A 내용")
    captured: dict[str, object] = {}

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        captured["prompt"] = prompt
        return "exam"

    monkeypatch.setattr(llm, "generate", fake_generate)

    pack.make_exam_pack("eng", data_dir=data_dir)

    prompt = captured["prompt"]
    assert isinstance(prompt, str)
    template = pack.PROMPT_PATH.read_text(encoding="utf-8")
    assert prompt.startswith(template)
    header_a = "\n\n## 강의노트: a\n노트 A 내용"
    header_b = "\n\n## 강의노트: b\n노트 B 내용"
    assert header_a in prompt
    assert header_b in prompt
    assert prompt.index(header_a) < prompt.index(header_b)


def test_make_exam_pack_passes_sorted_pdfs_or_empty_when_no_materials(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "노트 A")
    received: list[list[Path]] = []

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        received.append(documents)
        return "exam"

    monkeypatch.setattr(llm, "generate", fake_generate)

    pack.make_exam_pack("eng", data_dir=data_dir)
    assert received[-1] == []

    (data_dir / "eng" / "exam.md").unlink()
    materials_dir = data_dir / "eng" / "materials"
    materials_dir.mkdir(parents=True)
    b_pdf = materials_dir / "b.pdf"
    a_pdf = materials_dir / "a.pdf"
    b_pdf.write_bytes(b"%PDF-b")
    a_pdf.write_bytes(b"%PDF-a")

    pack.make_exam_pack("eng", data_dir=data_dir)
    assert received[-1] == [a_pdf, b_pdf]


def test_make_exam_pack_raises_when_no_notes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    called = False

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        nonlocal called
        called = True
        return "exam"

    monkeypatch.setattr(llm, "generate", fake_generate)

    with pytest.raises(FileNotFoundError):
        pack.make_exam_pack("eng", data_dir=data_dir)

    assert not called


def test_make_exam_pack_raises_when_output_exists(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "노트 A")
    existing_file = data_dir / "eng" / "exam.md"
    existing_file.write_text("existing exam", encoding="utf-8")

    called = False

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        nonlocal called
        called = True
        return "new exam"

    monkeypatch.setattr(llm, "generate", fake_generate)

    with pytest.raises(FileExistsError):
        pack.make_exam_pack("eng", data_dir=data_dir)

    assert existing_file.read_text(encoding="utf-8") == "existing exam"
    assert not called


def test_make_exam_pack_saves_with_custom_name(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "노트 A")
    monkeypatch.setattr(llm, "generate", lambda prompt, documents: "# 시험공부")

    output_path = pack.make_exam_pack("eng", data_dir=data_dir, name="exam-2026-12-28")

    expected_path = data_dir / "eng" / "exam-2026-12-28.md"
    assert output_path == expected_path
    assert expected_path.read_text(encoding="utf-8") == "# 시험공부"
