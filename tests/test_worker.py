"""worker 모듈 테스트."""

from pathlib import Path

import pytest

from lecture_ai import pipeline, worker
from lecture_ai.jobs import add_job, list_jobs
from lecture_ai.notes import generate
from lecture_ai.storage import get_dir

COURSE = "bio101"
TARGET = "2026-12-21-1"


@pytest.fixture
def paths(tmp_path: Path) -> tuple[Path, Path]:
    return tmp_path / "data", tmp_path / "jobs.db"


@pytest.fixture
def calls(monkeypatch: pytest.MonkeyPatch) -> list[str]:
    recorded: list[str] = []

    def fake_transcribe_course(course: str, audio_path: Path, data_dir: Path) -> Path:
        recorded.append(f"transcribe:{audio_path.stem}")
        output_path = get_dir(course, "transcripts", data_dir, create=True) / f"{audio_path.stem}.json"
        output_path.write_text('{"text": "hello"}', encoding="utf-8")
        return output_path

    def fake_make_notes(course: str, name: str, data_dir: Path) -> Path:
        recorded.append(f"notes:{name}")
        output_path = get_dir(course, "notes", data_dir, create=True) / f"{name}.md"
        output_path.write_text("# 제목", encoding="utf-8")
        return output_path

    monkeypatch.setattr(pipeline, "transcribe_course", fake_transcribe_course)
    monkeypatch.setattr(generate, "make_notes", fake_make_notes)
    return recorded


def write_audio(data_dir: Path, name: str) -> None:
    (get_dir(COURSE, "audio", data_dir, create=True) / name).write_bytes(b"")


def test_run_next_returns_false_when_no_jobs(paths: tuple[Path, Path], calls: list[str]) -> None:
    data_dir, db_path = paths
    assert worker.run_next(data_dir=data_dir, db_path=db_path) is False
    assert calls == []


def test_run_next_transcribes_then_writes_notes(paths: tuple[Path, Path], calls: list[str]) -> None:
    data_dir, db_path = paths
    write_audio(data_dir, f"{TARGET}.m4a")
    add_job(COURSE, "lecture", TARGET, db_path=db_path)

    assert worker.run_next(data_dir=data_dir, db_path=db_path) is True

    assert calls == [f"transcribe:{TARGET}", f"notes:{TARGET}"]
    [job] = list_jobs(COURSE, db_path=db_path)
    assert job["status"] == "done"
    assert job["error"] is None


def test_run_next_skips_existing_transcript(paths: tuple[Path, Path], calls: list[str]) -> None:
    data_dir, db_path = paths
    transcript_path = get_dir(COURSE, "transcripts", data_dir, create=True) / f"{TARGET}.json"
    transcript_path.write_text('{"text": "hello"}', encoding="utf-8")
    add_job(COURSE, "lecture", TARGET, db_path=db_path)

    assert worker.run_next(data_dir=data_dir, db_path=db_path) is True

    assert calls == [f"notes:{TARGET}"]
    [job] = list_jobs(COURSE, db_path=db_path)
    assert job["status"] == "done"


def test_run_next_records_failure(
    paths: tuple[Path, Path], calls: list[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    data_dir, db_path = paths
    write_audio(data_dir, f"{TARGET}.m4a")
    add_job(COURSE, "lecture", TARGET, db_path=db_path)

    def failing_make_notes(course: str, name: str, data_dir: Path) -> Path:
        raise RuntimeError("빈 응답")

    monkeypatch.setattr(generate, "make_notes", failing_make_notes)

    assert worker.run_next(data_dir=data_dir, db_path=db_path) is True

    [job] = list_jobs(COURSE, db_path=db_path)
    assert job["status"] == "failed"
    assert job["error"] == "RuntimeError: 빈 응답"


def test_run_next_processes_only_first_job(paths: tuple[Path, Path], calls: list[str]) -> None:
    data_dir, db_path = paths
    write_audio(data_dir, f"{TARGET}.m4a")
    write_audio(data_dir, "2026-12-21-2.m4a")
    add_job(COURSE, "lecture", TARGET, db_path=db_path)
    add_job(COURSE, "lecture", "2026-12-21-2", db_path=db_path)

    assert worker.run_next(data_dir=data_dir, db_path=db_path) is True

    first, second = list_jobs(COURSE, db_path=db_path)
    assert first["status"] == "done"
    assert second["status"] == "queued"
    assert calls == [f"transcribe:{TARGET}", f"notes:{TARGET}"]
