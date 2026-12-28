"""과목별 수업 시간표 모델과 파일 저장·조회."""

import json
from pathlib import Path
import tempfile

from pydantic import BaseModel, Field, field_validator, model_validator

from lecture_ai import storage

COURSE_NAME_PATTERN = r"^[a-z0-9-]+$"
TIME_PATTERN = r"^(?:[01]\d|2[0-3]):[0-5]\d$"
TIMETABLE_FILENAME = "timetable.json"


class Slot(BaseModel):
    day: int = Field(strict=True, ge=0, le=6)
    start: str = Field(pattern=TIME_PATTERN)
    end: str = Field(pattern=TIME_PATTERN)

    @model_validator(mode="after")
    def check_time_order(self) -> "Slot":
        if self.end <= self.start:
            raise ValueError("종료 시각은 시작 시각보다 늦어야 합니다.")
        return self


class Entry(BaseModel):
    course: str = Field(pattern=COURSE_NAME_PATTERN)
    title: str
    slots: list[Slot] = Field(min_length=1)

    @field_validator("title")
    @classmethod
    def check_title_not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("과목 이름은 공백뿐일 수 없습니다.")
        return value


class Timetable(BaseModel):
    courses: list[Entry]

    @field_validator("courses")
    @classmethod
    def check_unique_courses(cls, value: list[Entry]) -> list[Entry]:
        seen: set[str] = set()
        for entry in value:
            if entry.course in seen:
                raise ValueError("같은 과목이 중복되었습니다.")
            seen.add(entry.course)
        return value


def load_timetable(data_dir: Path) -> dict:
    """timetable.json을 읽어 검증된 시간표 딕셔너리를 반환한다."""
    path = Path(data_dir) / TIMETABLE_FILENAME
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
        return Timetable.model_validate(raw).model_dump()
    except (OSError, ValueError):
        return {"courses": []}


def save_timetable(data_dir: Path, timetable: dict) -> None:
    """과목 폴더를 준비한 뒤 시간표를 timetable.json에 원자적으로 저장한다."""
    data = Timetable.model_validate(timetable).model_dump()
    root = Path(data_dir)
    root.mkdir(parents=True, exist_ok=True)
    for entry in data["courses"]:
        storage.ensure_course_dirs(entry["course"], root)
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            dir=root,
            prefix=".timetable-",
            suffix=".tmp",
            delete=False,
        ) as tmp:
            tmp_path = Path(tmp.name)
            json.dump(data, tmp, ensure_ascii=False)
        tmp_path.replace(root / TIMETABLE_FILENAME)
    except Exception:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)
        raise
