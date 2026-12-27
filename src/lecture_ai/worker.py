"""대기열의 강의 작업을 꺼내 녹취록과 노트를 만드는 백그라운드 일꾼."""

from pathlib import Path
import sys
import threading
import time

from lecture_ai import jobs, pipeline
from lecture_ai.exam import pack
from lecture_ai.jobs import DEFAULT_DB_PATH
from lecture_ai.notes import generate
from lecture_ai.storage import DEFAULT_DATA_DIR, course_dir, get_dir

IDLE_SECONDS = 2


def run_job(job: dict, data_dir: Path = DEFAULT_DATA_DIR, db_path: Path = DEFAULT_DB_PATH) -> None:
    """강의 작업 하나를 녹취록과 노트까지 처리하고 상태를 기록한다."""
    job_id, course, target = job["id"], job["course"], job["target"]
    try:
        jobs.set_status(job_id, "transcribing", db_path=db_path)
        transcript_path = get_dir(course, "transcripts", data_dir) / f"{target}.json"
        if not transcript_path.exists():
            audio_paths = sorted(get_dir(course, "audio", data_dir).glob(f"{target}.*"))
            if not audio_paths:
                raise FileNotFoundError(f"녹음 파일이 없습니다: {target}")
            pipeline.transcribe_course(course, audio_paths[0], data_dir=data_dir)

        jobs.set_status(job_id, "writing_notes", db_path=db_path)
        note_path = get_dir(course, "notes", data_dir) / f"{target}.md"
        if not note_path.exists():
            generate.make_notes(course, target, data_dir=data_dir)

        jobs.set_status(job_id, "done", db_path=db_path)
    except Exception as error:
        jobs.set_status(job_id, "failed", f"{type(error).__name__}: {error}", db_path=db_path)


def run_exam_job(
    job: dict, data_dir: Path = DEFAULT_DATA_DIR, db_path: Path = DEFAULT_DB_PATH
) -> None:
    """시험자료 작업 하나를 처리하고 상태를 기록한다."""
    job_id, course, target = job["id"], job["course"], job["target"]
    try:
        jobs.set_status(job_id, "writing_exam", db_path=db_path)
        exam_path = course_dir(course, data_dir) / f"{target}.md"
        if not exam_path.exists():
            pack.make_exam_pack(course, data_dir=data_dir, name=target)
        jobs.set_status(job_id, "done", db_path=db_path)
    except Exception as error:
        jobs.set_status(job_id, "failed", f"{type(error).__name__}: {error}", db_path=db_path)


def run_next(data_dir: Path = DEFAULT_DATA_DIR, db_path: Path = DEFAULT_DB_PATH) -> bool:
    """대기 중인 작업 하나를 처리하고, 처리했으면 True를 반환한다."""
    job = jobs.next_queued(db_path)
    if job is None:
        return False
    if job["kind"] == "exam":
        run_exam_job(job, data_dir=data_dir, db_path=db_path)
    else:
        run_job(job, data_dir=data_dir, db_path=db_path)
    return True


def start_worker(
    data_dir: Path = DEFAULT_DATA_DIR, db_path: Path = DEFAULT_DB_PATH
) -> threading.Thread:
    """끊긴 작업을 되돌린 뒤 대기열을 계속 처리하는 스레드 하나를 켠다."""
    jobs.requeue_interrupted(db_path)

    def loop() -> None:
        while True:
            try:
                worked = run_next(data_dir=data_dir, db_path=db_path)
            except Exception as error:
                print(f"일꾼 오류: {error}", file=sys.stderr)
                worked = False
            if not worked:
                time.sleep(IDLE_SECONDS)

    thread = threading.Thread(target=loop, daemon=True)
    thread.start()
    return thread
