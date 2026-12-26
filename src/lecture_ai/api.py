"""과목 API."""

from pathlib import Path

from fastapi import FastAPI
from pydantic import BaseModel, Field

from lecture_ai import storage
from lecture_ai.storage import DEFAULT_DATA_DIR

COURSE_NAME_PATTERN = r"^[a-z0-9-]+$"


class CourseCreate(BaseModel):
    name: str = Field(pattern=COURSE_NAME_PATTERN)


def create_app(data_dir: Path = DEFAULT_DATA_DIR) -> FastAPI:
    """과목 API를 담은 FastAPI 앱을 만든다."""
    app = FastAPI()

    @app.get("/api/courses")
    def list_courses() -> list[str]:
        if not data_dir.is_dir():
            return []
        return sorted(entry.name for entry in data_dir.iterdir() if entry.is_dir())

    @app.post("/api/courses", status_code=201)
    def create_course(body: CourseCreate) -> dict[str, str]:
        storage.ensure_course_dirs(body.name, data_dir)
        return {"name": body.name}

    return app
