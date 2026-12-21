"""pipeline.py 테스트."""

from pathlib import Path

import pytest

from lecture_ai import cli, pipeline
from lecture_ai.notes import generate


def _patch_pipeline_deps(
    monkeypatch: pytest.MonkeyPatch,
) -> tuple[list[tuple[str, Path, Path]], list[tuple[str, str, Path]]]:
    transcribe_calls: list[tuple[str, Path, Path]] = []
    notes_calls: list[tuple[str, str, Path]] = []

    def fake_transcribe_course(
        course: str, audio_path: Path, data_dir: Path = cli.DEFAULT_DATA_DIR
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

    monkeypatch.setattr(cli, "transcribe_course", fake_transcribe_course)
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
