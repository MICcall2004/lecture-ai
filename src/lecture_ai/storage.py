"""data/<과목>/{audio,transcripts,notes,materials}/ 경로 규칙."""

from pathlib import Path

DEFAULT_DATA_DIR: Path = Path(__file__).resolve().parents[2] / "data"
SUBDIRS: tuple[str, ...] = ("audio", "transcripts", "notes", "materials")


def _validate_course(course: str) -> str:
    if not isinstance(course, str) or not course.strip():
        raise ValueError("과목명은 비어 있을 수 없습니다.")
    if "/" in course or "\\" in course or ".." in course or course == ".":
        raise ValueError(f"유효하지 않은 과목명입니다: {course!r}")
    return course


def _validate_subdir(subdir: str) -> str:
    if subdir not in SUBDIRS:
        raise ValueError(
            f"허용되지 않은 하위 폴더입니다: {subdir!r} (허용: {', '.join(SUBDIRS)})"
        )
    return subdir


def course_dir(
    course: str,
    data_dir: Path | str = DEFAULT_DATA_DIR,
    *,
    create: bool = False,
) -> Path:
    """과목 루트 경로(data/<과목>)를 반환한다."""
    _validate_course(course)
    path = Path(data_dir) / course
    if create:
        path.mkdir(parents=True, exist_ok=True)
    return path


def get_dir(
    course: str,
    subdir: str,
    data_dir: Path | str = DEFAULT_DATA_DIR,
    *,
    create: bool = False,
) -> Path:
    """과목의 하위 폴더 경로(data/<과목>/<subdir>)를 반환한다."""
    _validate_subdir(subdir)
    path = course_dir(course, data_dir=data_dir) / subdir
    if create:
        path.mkdir(parents=True, exist_ok=True)
    return path


def ensure_course_dirs(
    course: str,
    data_dir: Path | str = DEFAULT_DATA_DIR,
) -> dict[str, Path]:
    """과목의 4개 하위 폴더를 모두 생성하고 경로 딕셔너리를 반환한다."""
    return {
        subdir: get_dir(course, subdir, data_dir=data_dir, create=True)
        for subdir in SUBDIRS
    }
