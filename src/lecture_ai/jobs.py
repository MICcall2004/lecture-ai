"""SQLite 기반 백그라운드 작업 상태 저장."""

from contextlib import closing
from datetime import datetime
from pathlib import Path
import sqlite3

from lecture_ai.storage import DEFAULT_DATA_DIR

DEFAULT_DB_PATH: Path = DEFAULT_DATA_DIR / "jobs.db"

CREATE_TABLE_SQL = """
CREATE TABLE IF NOT EXISTS jobs (
    id INTEGER PRIMARY KEY,
    course TEXT,
    kind TEXT,
    target TEXT,
    status TEXT,
    error TEXT,
    updated_at TEXT
)
"""


def _connect(db_path: Path) -> sqlite3.Connection:
    db_path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute(CREATE_TABLE_SQL)
    return conn


def add_job(course: str, kind: str, target: str, db_path: Path = DEFAULT_DB_PATH) -> int:
    """대기열에 새 작업을 추가하고 작업 ID를 반환한다."""
    now = datetime.now().isoformat(timespec="seconds")
    with closing(_connect(db_path)) as conn:
        cursor = conn.execute(
            "INSERT INTO jobs (course, kind, target, status, error, updated_at) "
            "VALUES (?, ?, ?, 'queued', NULL, ?)",
            (course, kind, target, now),
        )
        conn.commit()
        assert cursor.lastrowid is not None
        return cursor.lastrowid


def set_status(
    job_id: int,
    status: str,
    error: str | None = None,
    db_path: Path = DEFAULT_DB_PATH,
) -> None:
    """작업의 상태와 오류 메시지를 갱신한다."""
    now = datetime.now().isoformat(timespec="seconds")
    with closing(_connect(db_path)) as conn:
        conn.execute(
            "UPDATE jobs SET status = ?, error = ?, updated_at = ? WHERE id = ?",
            (status, error, now, job_id),
        )
        conn.commit()


def requeue_interrupted(db_path: Path = DEFAULT_DB_PATH) -> None:
    """처리 중에 끊긴 작업을 다시 대기 상태로 되돌린다."""
    now = datetime.now().isoformat(timespec="seconds")
    with closing(_connect(db_path)) as conn:
        conn.execute(
            "UPDATE jobs SET status = 'queued', updated_at = ? "
            "WHERE status IN ('transcribing', 'writing_notes', 'writing_exam')",
            (now,),
        )
        conn.commit()


def next_queued(db_path: Path = DEFAULT_DB_PATH) -> dict | None:
    """대기 중인 작업 중 가장 오래된 작업 하나를 반환한다."""
    with closing(_connect(db_path)) as conn:
        row = conn.execute(
            "SELECT * FROM jobs WHERE status = 'queued' ORDER BY id LIMIT 1"
        ).fetchone()
        return dict(row) if row is not None else None


def list_jobs(course: str, db_path: Path = DEFAULT_DB_PATH) -> list[dict]:
    """지정한 과목의 작업 목록을 ID 순서로 반환한다."""
    with closing(_connect(db_path)) as conn:
        rows = conn.execute(
            "SELECT * FROM jobs WHERE course = ? ORDER BY id",
            (course,),
        ).fetchall()
        return [dict(row) for row in rows]


def delete_jobs(
    course: str,
    kind: str | None = None,
    target: str | None = None,
    db_path: Path = DEFAULT_DB_PATH,
) -> None:
    """조건에 맞는 작업 기록을 삭제한다."""
    if not db_path.exists():
        return
    clauses = ["course = ?"]
    params: list[str] = [course]
    if kind is not None:
        clauses.append("kind = ?")
        params.append(kind)
    if target is not None:
        clauses.append("target = ?")
        params.append(target)
    with closing(_connect(db_path)) as conn:
        conn.execute(f"DELETE FROM jobs WHERE {' AND '.join(clauses)}", params)
        conn.commit()
