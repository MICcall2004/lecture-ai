"""pipeline.py 테스트."""

import json
import os
import subprocess
import sys
from pathlib import Path

import pytest

from lecture_ai import pipeline
from lecture_ai.notes import generate
from lecture_ai.stt import local_mlx


def test_transcribe_course_saves_json_and_returns_path(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    fake_result = {"text": "Hello world", "segments": [{"id": 0, "text": "Hello world"}]}
    monkeypatch.setattr(
        local_mlx, "transcribe", lambda audio_path, glossary_path=None: fake_result
    )

    output_path = pipeline.transcribe_course(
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

    pipeline.transcribe_course(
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

    pipeline.transcribe_course(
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
        pipeline.transcribe_course(
            "cs101",
            Path("lec1.m4a"),
            data_dir=tmp_path / "data",
            glossary_dir=tmp_path / "glossary",
        )

    assert existing_file.read_text(encoding="utf-8") == existing_content
    assert not called


def _patch_pipeline_deps(
    monkeypatch: pytest.MonkeyPatch,
) -> tuple[list[tuple[str, Path, Path]], list[tuple[str, str, Path]]]:
    transcribe_calls: list[tuple[str, Path, Path]] = []
    notes_calls: list[tuple[str, str, Path]] = []

    def fake_transcribe_course(
        course: str, audio_path: Path, data_dir: Path = pipeline.DEFAULT_DATA_DIR
    ) -> Path:
        transcribe_calls.append((course, audio_path, data_dir))
        transcripts_dir = data_dir / course / "transcripts"
        transcripts_dir.mkdir(parents=True, exist_ok=True)
        output_path = transcripts_dir / f"{audio_path.stem}.json"
        output_path.write_text('{"text": "ok"}', encoding="utf-8")
        return output_path

    def fake_make_notes(
        course: str, name: str, data_dir: Path = generate.DEFAULT_DATA_DIR
    ) -> Path:
        notes_calls.append((course, name, data_dir))
        return data_dir / course / "notes" / f"{name}.md"

    monkeypatch.setattr(pipeline, "transcribe_course", fake_transcribe_course)
    monkeypatch.setattr(generate, "make_notes", fake_make_notes)
    return transcribe_calls, notes_calls


def test_process_course_transcribes_and_generates_notes_in_order(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    audio_dir = data_dir / "eng" / "audio"
    audio_dir.mkdir(parents=True)
    b_audio = audio_dir / "b.m4a"
    a_audio = audio_dir / "a.m4a"
    b_audio.write_bytes(b"b")
    a_audio.write_bytes(b"a")

    transcribe_calls, notes_calls = _patch_pipeline_deps(monkeypatch)

    result = pipeline.process_course("eng", data_dir=data_dir)

    assert transcribe_calls == [
        ("eng", a_audio, data_dir),
        ("eng", b_audio, data_dir),
    ]
    assert notes_calls == [
        ("eng", "a", data_dir),
        ("eng", "b", data_dir),
    ]
    assert result == [
        data_dir / "eng" / "notes" / "a.md",
        data_dir / "eng" / "notes" / "b.md",
    ]


def test_process_course_skips_transcribe_when_transcript_exists(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    audio_dir = data_dir / "eng" / "audio"
    transcripts_dir = data_dir / "eng" / "transcripts"
    audio_dir.mkdir(parents=True)
    transcripts_dir.mkdir(parents=True)
    (audio_dir / "a.m4a").write_bytes(b"a")
    (transcripts_dir / "a.json").write_text('{"text": "existing"}', encoding="utf-8")

    transcribe_calls, notes_calls = _patch_pipeline_deps(monkeypatch)

    result = pipeline.process_course("eng", data_dir=data_dir)

    assert transcribe_calls == []
    assert notes_calls == [("eng", "a", data_dir)]
    assert result == [data_dir / "eng" / "notes" / "a.md"]


def test_process_course_skips_notes_when_note_exists(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    transcripts_dir = data_dir / "eng" / "transcripts"
    notes_dir = data_dir / "eng" / "notes"
    transcripts_dir.mkdir(parents=True)
    notes_dir.mkdir(parents=True)
    (transcripts_dir / "a.json").write_text('{"text": "existing"}', encoding="utf-8")
    (notes_dir / "a.md").write_text("# existing", encoding="utf-8")

    transcribe_calls, notes_calls = _patch_pipeline_deps(monkeypatch)

    result = pipeline.process_course("eng", data_dir=data_dir)

    assert transcribe_calls == []
    assert notes_calls == []
    assert result == []


def test_pipeline_does_not_import_cli():
    code = "import sys, lecture_ai.pipeline; assert 'lecture_ai.cli' not in sys.modules"
    env = {**os.environ, "PYTHONPATH": str(Path(__file__).resolve().parents[1] / "src")}
    result = subprocess.run([sys.executable, "-c", code], env=env)
    assert result.returncode == 0


def test_process_course_ignores_hidden_files(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    audio_dir = data_dir / "eng" / "audio"
    audio_dir.mkdir(parents=True)
    (audio_dir / ".DS_Store").write_bytes(b"junk")
    a_audio = audio_dir / "a.m4a"
    a_audio.write_bytes(b"a")

    transcribe_calls, notes_calls = _patch_pipeline_deps(monkeypatch)

    result = pipeline.process_course("eng", data_dir=data_dir)

    assert transcribe_calls == [("eng", a_audio, data_dir)]
    assert notes_calls == [("eng", "a", data_dir)]
    assert result == [data_dir / "eng" / "notes" / "a.md"]


def test_process_course_returns_empty_when_audio_dir_missing(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    transcribe_calls, notes_calls = _patch_pipeline_deps(monkeypatch)

    result = pipeline.process_course("eng", data_dir=data_dir)

    assert transcribe_calls == []
    assert notes_calls == []
    assert result == []


def test_pipeline_does_not_import_cli():
    code = "import sys, lecture_ai.pipeline; assert 'lecture_ai.cli' not in sys.modules"
    env = {**os.environ, "PYTHONPATH": str(Path(__file__).resolve().parents[1] / "src")}
    result = subprocess.run([sys.executable, "-c", code], env=env)
    assert result.returncode == 0
