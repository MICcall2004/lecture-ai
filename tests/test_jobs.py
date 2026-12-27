"""jobs 모듈 테스트."""

from pathlib import Path

from lecture_ai.jobs import add_job, list_jobs, next_queued, requeue_interrupted, set_status


def test_add_job_and_next_queued(tmp_path: Path) -> None:
    db_path = tmp_path / "jobs.db"
    job_id = add_job("bio101", "lecture", "2026-12-21-1", db_path=db_path)

    job = next_queued(db_path=db_path)
    assert job is not None
    assert job["id"] == job_id
    assert job["course"] == "bio101"
    assert job["kind"] == "lecture"
    assert job["target"] == "2026-12-21-1"
    assert job["status"] == "queued"
    assert job["error"] is None
    assert isinstance(job["updated_at"], str)


def test_next_queued_advances_after_status_change(tmp_path: Path) -> None:
    db_path = tmp_path / "jobs.db"
    first_id = add_job("bio101", "lecture", "2026-12-21-1", db_path=db_path)
    second_id = add_job("bio101", "lecture", "2026-12-21-2", db_path=db_path)

    first = next_queued(db_path=db_path)
    assert first is not None
    assert first["id"] == first_id

    set_status(first_id, "transcribing", db_path=db_path)

    second = next_queued(db_path=db_path)
    assert second is not None
    assert second["id"] == second_id


def test_set_status_failed_with_error(tmp_path: Path) -> None:
    db_path = tmp_path / "jobs.db"
    job_id = add_job("bio101", "lecture", "2026-12-21-1", db_path=db_path)

    set_status(job_id, "failed", "boom", db_path=db_path)

    jobs = list_jobs("bio101", db_path=db_path)
    assert len(jobs) == 1
    assert jobs[0]["id"] == job_id
    assert jobs[0]["status"] == "failed"
    assert jobs[0]["error"] == "boom"


def test_list_jobs_filters_by_course_in_id_order(tmp_path: Path) -> None:
    db_path = tmp_path / "jobs.db"
    first_bio = add_job("bio101", "lecture", "2026-12-21-1", db_path=db_path)
    add_job("chem101", "lecture", "2026-12-21-1", db_path=db_path)
    second_bio = add_job("bio101", "exam", "exam-2026-12-21.md", db_path=db_path)

    jobs = list_jobs("bio101", db_path=db_path)
    assert [job["id"] for job in jobs] == [first_bio, second_bio]
    assert all(job["course"] == "bio101" for job in jobs)


def test_missing_db_returns_empty_results(tmp_path: Path) -> None:
    db_path = tmp_path / "jobs.db"

    assert next_queued(db_path=db_path) is None
    assert list_jobs("bio101", db_path=db_path) == []


def test_requeue_interrupted_only_resets_running_jobs(tmp_path: Path) -> None:
    db_path = tmp_path / "jobs.db"
    for status in ["transcribing", "writing_notes", "writing_exam", "done", "failed"]:
        job_id = add_job("bio101", "lecture", status, db_path=db_path)
        set_status(job_id, status, db_path=db_path)

    requeue_interrupted(db_path=db_path)

    statuses = [job["status"] for job in list_jobs("bio101", db_path=db_path)]
    assert statuses == ["queued", "queued", "queued", "done", "failed"]
