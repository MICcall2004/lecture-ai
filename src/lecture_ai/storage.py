"""data/<과목>/{audio,transcripts,notes,materials}/ 경로 규칙."""

from datetime import datetime
from pathlib import Path
import shutil
import tempfile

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
) -> Path:
    """과목 루트 경로(data/<과목>)를 반환한다."""
    _validate_course(course)
    return Path(data_dir) / course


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


def list_pdfs(materials_dir: Path) -> list[Path]:
    """PDF를 확장자 대소문자 구분 없이, 숨김 파일을 빼고 이름순으로 반환한다."""
    if not materials_dir.is_dir():
        return []
    return sorted(
        (
            p
            for p in materials_dir.iterdir()
            if p.is_file() and not p.name.startswith(".") and p.suffix.lower() == ".pdf"
        ),
        key=lambda p: p.name,
    )


def move_to_trash(paths: list[Path], data_dir: Path) -> None:
    """지정한 파일·폴더를 data_dir/.trash 아래로 상대 경로를 유지해 옮긴다."""
    root = Path(data_dir).resolve()
    trash_root = root / ".trash" / datetime.now().strftime("%Y%m%d-%H%M%S-%f")
    for path in paths:
        if not path.exists():
            continue
        rel = path.resolve().relative_to(root)
        dest = trash_root / rel
        dest.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(path, dest)


def write_text_atomic(path: Path, text: str) -> None:
    """같은 폴더의 임시 파일에 UTF-8로 쓴 뒤 이름을 바꿔 저장한다."""
    tmp_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            mode="w",
            encoding="utf-8",
            dir=path.parent,
            prefix=".",
            suffix=".tmp",
            delete=False,
        ) as tmp:
            tmp_path = Path(tmp.name)
            tmp.write(text)
        tmp_path.replace(path)
    except BaseException:
        if tmp_path is not None:
            tmp_path.unlink(missing_ok=True)
        raise
