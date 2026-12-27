"""worker 모듈 테스트."""

from collections.abc import Callable, Iterator
from pathlib import Path
import sqlite3
import threading
import time

import pytest

from lecture_ai import jobs, pipeline, worker
from lecture_ai.exam import pack
from lecture_ai.jobs import add_job, list_jobs, set_status
from lecture_ai.notes import generate
from lecture_ai.storage import get_dir

COURSE = "bio101"
TARGET = "2026-12-21-1"
SECOND_TARGET = "2026-12-21-2"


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


@pytest.fixture
def start(
    paths: tuple[Path, Path], calls: list[str], monkeypatch: pytest.MonkeyPatch
) -> Iterator[Callable[[], list[bool]]]:
    """스레드를 켜고 run_next 결과 목록을 돌려주며, 테스트가 끝나면 스레드를 영원히 멈춰 둔다."""
    data_dir, db_path = paths
    results: list[bool] = []
    finished = threading.Event()
    parked = threading.Event()
    real_run_next = worker.run_next

    def recording_run_next(data_dir: Path, db_path: Path) -> bool:
        if finished.is_set():
            parked.set()
            threading.Event().wait()
        results.append(real_run_next(data_dir=data_dir, db_path=db_path))
        return results[-1]

    def start_and_record() -> list[bool]:
        worker.start_worker(data_dir=data_dir, db_path=db_path)
        return results

    monkeypatch.setattr(worker, "IDLE_SECONDS", 0.01)
    monkeypatch.setattr(worker, "run_next", recording_run_next)
    yield start_and_record
    finished.set()
    parked.wait(timeout=5)


def wait_until(condition: Callable[[], bool]) -> None:
    deadline = time.monotonic() + 5
    while not condition():
        assert time.monotonic() < deadline, "제한 시간 안에 조건이 충족되지 않았습니다"
        time.sleep(0.01)


def statuses(db_path: Path) -> list[str]:
    return [job["status"] for job in list_jobs(COURSE, db_path=db_path)]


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


def test_start_worker_processes_queue_in_order(
    paths: tuple[Path, Path], calls: list[str], start: Callable[[], list[bool]]
) -> None:
    data_dir, db_path = paths
    for target in [TARGET, SECOND_TARGET]:
        write_audio(data_dir, f"{target}.m4a")
        add_job(COURSE, "lecture", target, db_path=db_path)

    start()

    wait_until(lambda: statuses(db_path) == ["done", "done"])
    assert calls == [
        f"transcribe:{TARGET}",
        f"notes:{TARGET}",
        f"transcribe:{SECOND_TARGET}",
        f"notes:{SECOND_TARGET}",
    ]


def test_start_worker_processes_job_added_while_idle(
    paths: tuple[Path, Path], start: Callable[[], list[bool]]
) -> None:
    data_dir, db_path = paths
    results = start()
    wait_until(lambda: False in results)

    write_audio(data_dir, f"{TARGET}.m4a")
    add_job(COURSE, "lecture", TARGET, db_path=db_path)

    wait_until(lambda: statuses(db_path) == ["done"])


def test_start_worker_continues_after_failure(
    paths: tuple[Path, Path], start: Callable[[], list[bool]]
) -> None:
    data_dir, db_path = paths
    add_job(COURSE, "lecture", TARGET, db_path=db_path)
    write_audio(data_dir, f"{SECOND_TARGET}.m4a")
    add_job(COURSE, "lecture", SECOND_TARGET, db_path=db_path)

    start()

    wait_until(lambda: statuses(db_path) == ["failed", "done"])


def test_start_worker_resumes_interrupted_job(
    paths: tuple[Path, Path], start: Callable[[], list[bool]]
) -> None:
    data_dir, db_path = paths
    write_audio(data_dir, f"{TARGET}.m4a")
    job_id = add_job(COURSE, "lecture", TARGET, db_path=db_path)
    set_status(job_id, "transcribing", db_path=db_path)

    start()

    wait_until(lambda: statuses(db_path) == ["done"])


def test_start_worker_continues_after_db_error(
    paths: tuple[Path, Path],
    start: Callable[[], list[bool]],
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    data_dir, db_path = paths
    write_audio(data_dir, f"{TARGET}.m4a")
    add_job(COURSE, "lecture", TARGET, db_path=db_path)

    real_next_queued = jobs.next_queued
    failed_once = False

    def flaky_next_queued(path: Path = jobs.DEFAULT_DB_PATH) -> dict | None:
        nonlocal failed_once
        if not failed_once:
            failed_once = True
            raise sqlite3.OperationalError("database is locked")
        return real_next_queued(path)

    monkeypatch.setattr(jobs, "next_queued", flaky_next_queued)

    start()

    wait_until(lambda: statuses(db_path) == ["done"])
    assert "일꾼 오류: database is locked" in capsys.readouterr().err


def test_run_next_processes_exam_job(
    paths: tuple[Path, Path], calls: list[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    data_dir, db_path = paths
    exam_calls: list[tuple[str, Path, str]] = []

    def fake_make_exam_pack(course: str, data_dir: Path, name: str = "exam") -> Path:
        exam_calls.append((course, data_dir, name))
        return data_dir / course / f"{name}.md"

    monkeypatch.setattr(pack, "make_exam_pack", fake_make_exam_pack)
    add_job(COURSE, "exam", "exam-2026-12-28", db_path=db_path)

    assert worker.run_next(data_dir=data_dir, db_path=db_path) is True

    assert exam_calls == [(COURSE, data_dir, "exam-2026-12-28")]
    assert calls == []
    [job] = list_jobs(COURSE, db_path=db_path)
    assert job["status"] == "done"
    assert job["error"] is None


def test_run_next_records_exam_job_failure(
    paths: tuple[Path, Path], calls: list[str], monkeypatch: pytest.MonkeyPatch
) -> None:
    data_dir, db_path = paths

    def failing_make_exam_pack(course: str, data_dir: Path, name: str = "exam") -> Path:
        raise RuntimeError("시험 생성 실패")

    monkeypatch.setattr(pack, "make_exam_pack", failing_make_exam_pack)
    add_job(COURSE, "exam", "exam", db_path=db_path)

    assert worker.run_next(data_dir=data_dir, db_path=db_path) is True

    assert calls == []
    [job] = list_jobs(COURSE, db_path=db_path)
    assert job["status"] == "failed"
    assert job["error"] == "RuntimeError: 시험 생성 실패"
