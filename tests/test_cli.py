"""cli.py 테스트."""

import json
from pathlib import Path

import pytest

from lecture_ai import cli
from lecture_ai.exam import pack
from lecture_ai.notes import generate
from lecture_ai.stt import local_mlx


def test_transcribe_course_saves_json_and_returns_path(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    fake_result = {"text": "Hello world", "segments": [{"id": 0, "text": "Hello world"}]}
    monkeypatch.setattr(
        local_mlx, "transcribe", lambda audio_path, glossary_path=None: fake_result
    )

    output_path = cli.transcribe_course(
        "cs101",
        Path("lec1.m4a"),
        data_dir=tmp_path / "data",
        glossary_dir=tmp_path / "glossary",
    )

    expected_path = tmp_path / "data" / "cs101" / "transcripts" / "lec1.json"
    assert output_path == expected_path
    assert expected_path.exists()
    assert json.loads(expected_path.read_text(encoding="utf-8")) == fake_result


def test_transcribe_course_passes_existing_glossary_path(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    glossary_dir = tmp_path / "glossary"
    glossary_dir.mkdir()
    glossary_file = glossary_dir / "cs101.txt"
    glossary_file.write_text("recursion\n", encoding="utf-8")

    received: dict[str, object] = {}

    def fake_transcribe(audio_path, glossary_path=None):
        received["glossary_path"] = glossary_path
        return {"text": "ok"}

    monkeypatch.setattr(local_mlx, "transcribe", fake_transcribe)

    cli.transcribe_course(
        "cs101",
        Path("lec1.m4a"),
        data_dir=tmp_path / "data",
        glossary_dir=glossary_dir,
    )

    assert received["glossary_path"] == glossary_file


def test_transcribe_course_passes_none_when_glossary_missing(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    received: dict[str, object] = {}

    def fake_transcribe(audio_path, glossary_path=None):
        received["glossary_path"] = glossary_path
        return {"text": "ok"}

    monkeypatch.setattr(local_mlx, "transcribe", fake_transcribe)

    cli.transcribe_course(
        "cs101",
        Path("lec1.m4a"),
        data_dir=tmp_path / "data",
        glossary_dir=tmp_path / "glossary",
    )

    assert received["glossary_path"] is None


def test_transcribe_course_raises_when_output_exists(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    transcripts_dir = tmp_path / "data" / "cs101" / "transcripts"
    transcripts_dir.mkdir(parents=True)
    existing_file = transcripts_dir / "lec1.json"
    existing_content = '{"text": "existing"}'
    existing_file.write_text(existing_content, encoding="utf-8")

    called = False

    def fake_transcribe(audio_path, glossary_path=None):
        nonlocal called
        called = True
        return {"text": "new"}

    monkeypatch.setattr(local_mlx, "transcribe", fake_transcribe)

    with pytest.raises(FileExistsError):
        cli.transcribe_course(
            "cs101",
            Path("lec1.m4a"),
            data_dir=tmp_path / "data",
            glossary_dir=tmp_path / "glossary",
        )

    assert existing_file.read_text(encoding="utf-8") == existing_content
    assert not called


def test_main_transcribe_calls_transcribe_course(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    recorded: list[tuple[str, Path]] = []

    def fake_transcribe_course(course: str, audio_path: Path) -> Path:
        recorded.append((course, audio_path))
        return tmp_path / "lec1.json"

    monkeypatch.setattr(cli, "transcribe_course", fake_transcribe_course)

    exit_code = cli.main(["transcribe", "cs101", "lec1.m4a"])

    assert exit_code == 0
    assert recorded == [("cs101", Path("lec1.m4a"))]


def test_main_notes_calls_make_notes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    recorded: list[tuple[str, str]] = []

    def fake_make_notes(course: str, name: str) -> Path:
        recorded.append((course, name))
        return tmp_path / "test.md"

    monkeypatch.setattr(generate, "make_notes", fake_make_notes)

    exit_code = cli.main(["notes", "eng", "test"])

    assert exit_code == 0
    assert recorded == [("eng", "test")]


def test_main_exam_calls_make_exam_pack(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    recorded: list[str] = []

    def fake_make_exam_pack(course: str) -> Path:
        recorded.append(course)
        return tmp_path / "exam.md"

    monkeypatch.setattr(pack, "make_exam_pack", fake_make_exam_pack)

    exit_code = cli.main(["exam", "eng"])

    assert exit_code == 0
    assert recorded == ["eng"]
