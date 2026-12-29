"""과목·강의·강의자료·시험자료 API."""

from datetime import date
import json
from pathlib import Path
import re
import shutil
import tempfile
import threading

from fastapi import FastAPI, Form, HTTPException, Request, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from lecture_ai import jobs, storage, timetable
from lecture_ai.notes.generate import note_title
from lecture_ai.storage import DEFAULT_DATA_DIR

DATE_ID_PATTERN = re.compile(r"^\d{4}-\d{2}-\d{2}-\d+$")
EXAM_NAME_PATTERN = re.compile(r"^exam(-\d{4}-\d{2}-\d{2}(-\d+)?)?$")
LECTURE_EXTENSIONS = {".m4a", ".mp3", ".wav", ".aac", ".webm"}
TIMETABLE_IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg"}
SAFE_HTTP_METHODS = {"GET", "HEAD", "OPTIONS"}
BLOCKED_FETCH_SITES = {"cross-site", "same-site"}
MAX_UPLOAD_BYTES = 500 * 1024 * 1024
MAX_TIMETABLE_IMAGE_BYTES = 10 * 1024 * 1024
WEB_DIST: Path = Path(__file__).resolve().parents[2] / "web" / "dist"


class CourseCreate(BaseModel):
    name: str = Field(pattern=timetable.COURSE_NAME_PATTERN)


def next_lecture_id(dirs: list[Path], day: date) -> str:
    """해당 날짜로 audio·transcripts·notes 어디에도 없는 강의 id를 반환한다."""
    n = 1
    while any(p.is_file() for d in dirs for p in d.glob(f"{day}-{n}.*")):
        n += 1
    return f"{day}-{n}"


def next_exam_name(used: set[str], today: date) -> str:
    """아직 안 쓴 시험자료 이름(exam, exam-2026-12-28, exam-2026-12-28-2, ...)을 반환한다."""
    if "exam" not in used:
        return "exam"
    base = f"exam-{today}"
    if base not in used:
        return base
    n = 2
    while f"{base}-{n}" in used:
        n += 1
    return f"{base}-{n}"


def _audio_files(audio_dir: Path) -> list[Path]:
    if not audio_dir.is_dir():
        return []
    return [p for p in audio_dir.iterdir() if p.is_file() and not p.name.startswith(".")]


def _lecture_date(lecture_id: str) -> str | None:
    return lecture_id[:10] if DATE_ID_PATTERN.match(lecture_id) else None


def _read_quiz(quiz_path: Path) -> list[dict] | None:
    try:
        data = json.loads(quiz_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return data if isinstance(data, list) else None


def create_app(data_dir: Path = DEFAULT_DATA_DIR, web_dist: Path = WEB_DIST) -> FastAPI:
    """과목·강의·강의자료·시험자료 API를 담은 FastAPI 앱을 만든다."""
    app = FastAPI()
    db_path = data_dir / "jobs.db"
    upload_lock = threading.Lock()
    exam_lock = threading.Lock()

    @app.middleware("http")
    async def block_cross_site_requests(request: Request, call_next):
        fetch_site = request.headers.get("sec-fetch-site", "").strip().lower()
        if request.method.upper() not in SAFE_HTTP_METHODS and fetch_site in BLOCKED_FETCH_SITES:
            return JSONResponse(
                status_code=403,
                content={"detail": "다른 웹사이트의 요청은 허용되지 않습니다."},
            )
        return await call_next(request)

    def course_path_or_404(course: str) -> Path:
        if course.startswith("."):
            raise HTTPException(status_code=404, detail="과목을 찾을 수 없습니다.")
        try:
            course_path = storage.course_dir(course, data_dir)
        except ValueError:
            raise HTTPException(status_code=404, detail="과목을 찾을 수 없습니다.")
        if not course_path.is_dir():
            raise HTTPException(status_code=404, detail="과목을 찾을 수 없습니다.")
        return course_path

    def course_jobs(course: str, kind: str) -> list[dict]:
        return [job for job in jobs.list_jobs(course, db_path=db_path) if job["kind"] == kind]

    def ensure_no_active_jobs(course: str) -> None:
        if any(
            job["status"] not in {"done", "failed"}
            for job in jobs.list_jobs(course, db_path=db_path)
        ):
            raise HTTPException(
                status_code=409, detail="진행 중인 작업이 있어 삭제할 수 없습니다."
            )

    @app.get("/api/courses")
    def list_courses() -> list[str]:
        if not data_dir.is_dir():
            return []
        return sorted(
            entry.name
            for entry in data_dir.iterdir()
            if entry.is_dir() and not entry.name.startswith(".")
        )

    @app.post("/api/courses", status_code=201)
    def create_course(body: CourseCreate) -> dict[str, str]:
        storage.ensure_course_dirs(body.name, data_dir)
        return {"name": body.name}

    @app.delete("/api/courses", status_code=204)
    def delete_all_courses() -> None:
        courses = list_courses()
        if not courses:
            return
        for course in courses:
            ensure_no_active_jobs(course)
        current = timetable.load_timetable(data_dir)
        storage.move_to_trash(
            [storage.course_dir(course, data_dir) for course in courses], data_dir
        )
        for course in courses:
            jobs.delete_jobs(course, db_path=db_path)
        if current["courses"]:
            timetable.save_timetable(data_dir, {"courses": [], "term": current["term"]})

    @app.delete("/api/courses/{course}", status_code=204)
    def delete_course(course: str) -> None:
        if course not in list_courses():
            raise HTTPException(status_code=404, detail="과목을 찾을 수 없습니다.")
        course_path = course_path_or_404(course)
        ensure_no_active_jobs(course)
        storage.move_to_trash([course_path], data_dir)
        jobs.delete_jobs(course, db_path=db_path)
        current = timetable.load_timetable(data_dir)
        remaining = [entry for entry in current["courses"] if entry["course"] != course]
        if len(remaining) != len(current["courses"]):
            timetable.save_timetable(
                data_dir, {"courses": remaining, "term": current["term"]}
            )

    @app.get("/api/courses/{course}/lectures")
    def list_lectures(course: str) -> list[dict[str, str | None]]:
        course_path_or_404(course)
        audio_dir = storage.get_dir(course, "audio", data_dir)
        notes_dir = storage.get_dir(course, "notes", data_dir)
        latest_jobs = {job["target"]: job for job in course_jobs(course, "lecture")}
        items = []
        for path in sorted(_audio_files(audio_dir), key=lambda p: p.stem, reverse=True):
            lecture_id = path.stem
            note_path = notes_dir / f"{lecture_id}.md"
            has_note = note_path.is_file()
            title = note_title(note_path.read_text(encoding="utf-8")) if has_note else None
            job = latest_jobs.get(lecture_id)
            if job is not None:
                status, error = job["status"], job["error"]
            elif has_note:
                status, error = "done", None
            else:
                status, error = "failed", "처리 기록 없음"
            items.append(
                {
                    "id": lecture_id,
                    "date": _lecture_date(lecture_id),
                    "title": title,
                    "status": status,
                    "error": error,
                }
            )
        return items

    @app.post("/api/courses/{course}/lectures", status_code=201)
    def upload_lecture(
        course: str,
        file: UploadFile,
        lecture_date: date | None = Form(None),
    ) -> dict[str, str]:
        course_path_or_404(course)
        today = date.today()
        target_date = lecture_date or today
        if target_date > today:
            raise HTTPException(status_code=422, detail="미래 날짜는 지정할 수 없습니다.")
        audio_dir = storage.get_dir(course, "audio", data_dir)
        ext = Path(file.filename or "").suffix.lower()
        if ext not in LECTURE_EXTENSIONS:
            raise HTTPException(status_code=400, detail="지원하지 않는 파일 형식입니다.")
        if file.size is not None and file.size > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="파일 크기가 제한을 초과했습니다.")
        audio_dir.mkdir(parents=True, exist_ok=True)
        lecture_dirs = [
            audio_dir,
            storage.get_dir(course, "transcripts", data_dir),
            storage.get_dir(course, "notes", data_dir),
        ]
        with upload_lock:
            lecture_id = next_lecture_id(lecture_dirs, target_date)
            target = audio_dir / f"{lecture_id}{ext}"
            target.touch(exist_ok=False)
        try:
            with target.open("wb") as out:
                shutil.copyfileobj(file.file, out)
            jobs.add_job(course, "lecture", lecture_id, db_path=db_path)
        except Exception:
            target.unlink(missing_ok=True)
            raise
        return {"id": lecture_id}

    @app.delete("/api/courses/{course}/lectures/{lecture_id}", status_code=204)
    def delete_lecture(course: str, lecture_id: str) -> None:
        course_path_or_404(course)
        audio_dir = storage.get_dir(course, "audio", data_dir)
        if not any(p.stem == lecture_id for p in _audio_files(audio_dir)):
            raise HTTPException(status_code=404, detail="강의를 찾을 수 없습니다.")
        ensure_no_active_jobs(course)
        paths = [
            p
            for subdir in ("audio", "transcripts", "notes")
            if (d := storage.get_dir(course, subdir, data_dir)).is_dir()
            for p in d.iterdir()
            if p.is_file() and not p.name.startswith(".") and p.stem == lecture_id
        ]
        storage.move_to_trash(paths, data_dir)
        jobs.delete_jobs(course, kind="lecture", target=lecture_id, db_path=db_path)

    @app.post("/api/courses/{course}/lectures/{lecture_id}/retry", status_code=202)
    def retry_lecture(course: str, lecture_id: str) -> dict[str, str]:
        course_path_or_404(course)
        audio_dir = storage.get_dir(course, "audio", data_dir)
        if not any(p.stem == lecture_id for p in _audio_files(audio_dir)):
            raise HTTPException(status_code=404, detail="강의를 찾을 수 없습니다.")
        jobs.add_job(course, "lecture", lecture_id, db_path=db_path)
        return {"id": lecture_id}

    @app.get("/api/courses/{course}/lectures/{lecture_id}/note")
    def get_lecture_note(course: str, lecture_id: str) -> dict[str, str | None]:
        course_path_or_404(course)
        note_path = storage.get_dir(course, "notes", data_dir) / f"{lecture_id}.md"
        if not note_path.is_file():
            raise HTTPException(status_code=404, detail="노트를 찾을 수 없습니다.")
        markdown = note_path.read_text(encoding="utf-8")
        return {"title": note_title(markdown), "markdown": markdown}

    @app.get("/api/courses/{course}/materials")
    def list_materials(course: str) -> list[str]:
        course_path_or_404(course)
        materials_dir = storage.get_dir(course, "materials", data_dir)
        return [p.name for p in storage.list_pdfs(materials_dir)]

    @app.post("/api/courses/{course}/materials", status_code=201)
    def upload_material(course: str, file: UploadFile) -> dict[str, str]:
        course_path_or_404(course)
        materials_dir = storage.get_dir(course, "materials", data_dir)
        name = Path(file.filename or "").name
        if Path(name).suffix.lower() != ".pdf":
            raise HTTPException(status_code=400, detail="PDF 파일만 올릴 수 있습니다.")
        if file.size is not None and file.size > MAX_UPLOAD_BYTES:
            raise HTTPException(status_code=413, detail="파일 크기가 제한을 초과했습니다.")
        materials_dir.mkdir(parents=True, exist_ok=True)
        target = materials_dir / name
        try:
            target.touch(exist_ok=False)
        except FileExistsError:
            raise HTTPException(status_code=409, detail="같은 이름의 파일이 이미 있습니다.")
        try:
            with target.open("wb") as out:
                shutil.copyfileobj(file.file, out)
        except Exception:
            target.unlink(missing_ok=True)
            raise
        return {"name": name}

    @app.delete("/api/courses/{course}/materials/{name}", status_code=204)
    def delete_material(course: str, name: str) -> None:
        if name not in list_materials(course):
            raise HTTPException(status_code=404, detail="자료를 찾을 수 없습니다.")
        ensure_no_active_jobs(course)
        storage.move_to_trash(
            [storage.get_dir(course, "materials", data_dir) / name], data_dir
        )

    @app.get("/api/courses/{course}/exams")
    def list_exams(course: str) -> list[dict[str, str | None]]:
        course_path = course_path_or_404(course)
        latest_jobs = {job["target"]: job for job in course_jobs(course, "exam")}
        file_names = {
            p.stem
            for p in course_path.iterdir()
            if p.is_file() and p.suffix == ".md" and EXAM_NAME_PATTERN.fullmatch(p.stem)
        }
        items = []
        for name in sorted(file_names | latest_jobs.keys(), reverse=True):
            job = latest_jobs.get(name)
            status, error = (job["status"], job["error"]) if job is not None else ("done", None)
            items.append({"name": name, "status": status, "error": error})
        return items

    @app.post("/api/courses/{course}/exams", status_code=202)
    def create_exam(course: str) -> dict[str, str]:
        course_path = course_path_or_404(course)
        notes_dir = storage.get_dir(course, "notes", data_dir)
        if not notes_dir.is_dir() or not any(p.is_file() for p in notes_dir.glob("*.md")):
            raise HTTPException(status_code=400, detail="노트가 없습니다.")
        with exam_lock:
            used = {p.stem for p in course_path.glob("exam*.md") if p.is_file()} | {
                job["target"] for job in course_jobs(course, "exam")
            }
            name = next_exam_name(used, date.today())
            jobs.add_job(course, "exam", name, db_path=db_path)
        return {"name": name}

    @app.get("/api/courses/{course}/exams/{name}")
    def get_exam(course: str, name: str) -> dict[str, object]:
        course_path = course_path_or_404(course)
        if not EXAM_NAME_PATTERN.fullmatch(name):
            raise HTTPException(status_code=404, detail="시험자료를 찾을 수 없습니다.")
        exam_path = course_path / f"{name}.md"
        if not exam_path.is_file():
            raise HTTPException(status_code=404, detail="시험자료를 찾을 수 없습니다.")
        return {
            "name": name,
            "markdown": exam_path.read_text(encoding="utf-8"),
            "quiz": _read_quiz(course_path / "exam_quizzes" / f"{name}.json"),
        }

    @app.delete("/api/courses/{course}/exams/{name}", status_code=204)
    def delete_exam(course: str, name: str) -> None:
        course_path = course_path_or_404(course)
        if not any(item["name"] == name for item in list_exams(course)):
            raise HTTPException(status_code=404, detail="시험자료를 찾을 수 없습니다.")
        ensure_no_active_jobs(course)
        storage.move_to_trash(
            [
                course_path / f"{name}.md",
                course_path / "exam_images" / name,
                course_path / "exam_quizzes" / f"{name}.json",
            ],
            data_dir,
        )
        jobs.delete_jobs(course, kind="exam", target=name, db_path=db_path)

    @app.get("/api/courses/{course}/exam_images/{name}/{number}.jpg")
    def get_exam_image(course: str, name: str, number: int) -> FileResponse:
        course_path = course_path_or_404(course)
        if not EXAM_NAME_PATTERN.fullmatch(name):
            raise HTTPException(status_code=404, detail="그림을 찾을 수 없습니다.")
        image_path = course_path / "exam_images" / name / f"{number}.jpg"
        if not image_path.is_file():
            raise HTTPException(status_code=404, detail="그림을 찾을 수 없습니다.")
        return FileResponse(image_path, media_type="image/jpeg")

    @app.get("/api/summary")
    def list_summary() -> list[dict[str, object]]:
        return [
            {
                "name": course,
                "lectures": list_lectures(course),
                "materials": len(list_materials(course)),
                "exams": len(list_exams(course)),
            }
            for course in list_courses()
        ]

    @app.get("/api/timetable")
    def get_timetable() -> dict[str, object]:
        return timetable.load_timetable(data_dir)

    @app.put("/api/timetable")
    def put_timetable(body: timetable.Timetable) -> dict[str, object]:
        data = body.model_dump()
        timetable.save_timetable(data_dir, data)
        return data

    @app.post("/api/timetable/extract")
    def extract_timetable(file: UploadFile) -> dict[str, object]:
        ext = Path(file.filename or "").suffix.lower()
        if ext not in TIMETABLE_IMAGE_EXTENSIONS:
            raise HTTPException(status_code=400, detail="PNG 또는 JPEG 이미지 파일만 올릴 수 있습니다.")
        if file.size is not None and file.size > MAX_TIMETABLE_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="파일 크기가 제한을 초과했습니다.")
        data = file.file.read(MAX_TIMETABLE_IMAGE_BYTES + 1)
        if len(data) > MAX_TIMETABLE_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="파일 크기가 제한을 초과했습니다.")
        tmp_path: Path | None = None
        try:
            with tempfile.NamedTemporaryFile(prefix="timetable-", suffix=ext, delete=False) as tmp:
                tmp_path = Path(tmp.name)
                tmp.write(data)
            try:
                courses = timetable.extract_timetable(tmp_path)
            except Exception:
                raise HTTPException(status_code=502, detail="시간표 추출에 실패했습니다.")
        finally:
            if tmp_path is not None:
                tmp_path.unlink(missing_ok=True)
        return {"courses": courses}

    if (web_dist / "index.html").is_file():
        app.mount("/", StaticFiles(directory=web_dist, html=True), name="web")

    return app
