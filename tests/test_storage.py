"""storage.py 경로 규칙 테스트."""

from pathlib import Path
import sys

import pytest

_SRC_DIR = Path(__file__).resolve().parents[1] / "src"
if str(_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(_SRC_DIR))

from lecture_ai.storage import (  # noqa: E402
    DEFAULT_DATA_DIR,
    SUBDIRS,
    course_dir,
    ensure_course_dirs,
    get_dir,
)


def test_default_data_dir_points_to_repo_data():
    repo_root = Path(__file__).resolve().parents[1]
    assert DEFAULT_DATA_DIR == repo_root / "data"
    assert course_dir("econ101") == repo_root / "data" / "econ101"
    assert get_dir("econ101", "notes") == repo_root / "data" / "econ101" / "notes"


@pytest.mark.parametrize("subdir", ["audio", "transcripts", "notes", "materials"])
def test_get_dir_returns_expected_path_without_creating(tmp_path: Path, subdir: str):
    path = get_dir("cs101", subdir, data_dir=tmp_path)
    assert path == tmp_path / "cs101" / subdir
    assert not path.exists()


def test_course_dir_create_option(tmp_path: Path):
    path = course_dir("cs101", data_dir=tmp_path, create=True)
    assert path == tmp_path / "cs101"
    assert path.is_dir()
    # 이미 존재할 때 다시 호출해도 오류 없음
    assert course_dir("cs101", data_dir=tmp_path, create=True) == path


def test_get_dir_create_option_and_str_root(tmp_path: Path):
    path = get_dir("운영체제", "audio", data_dir=str(tmp_path), create=True)
    assert path == tmp_path / "운영체제" / "audio"
    assert path.is_dir()


def test_ensure_course_dirs_creates_all_four(tmp_path: Path):
    dirs = ensure_course_dirs("algo", data_dir=tmp_path)
    assert set(dirs.keys()) == set(SUBDIRS)
    assert len(dirs) == 4
    for subdir, path in dirs.items():
        assert path == tmp_path / "algo" / subdir
        assert path.is_dir()


@pytest.mark.parametrize(
    "bad_subdir",
    ["", "AUDIO", "video", "slides", "audio/sub", "../audio", "raw"],
)
def test_invalid_subdir_raises_value_error(tmp_path: Path, bad_subdir: str):
    with pytest.raises(ValueError):
        get_dir("cs101", bad_subdir, data_dir=tmp_path)


@pytest.mark.parametrize(
    "bad_course",
    [
        "",
        "   ",
        ".",
        "..",
        "../secret",
        "a/b",
        "a\\b",
        "/abs",
        "foo..bar",
    ],
)
def test_invalid_course_raises_value_error(tmp_path: Path, bad_course: str):
    with pytest.raises(ValueError):
        course_dir(bad_course, data_dir=tmp_path)
    with pytest.raises(ValueError):
        get_dir(bad_course, "audio", data_dir=tmp_path)
    with pytest.raises(ValueError):
        ensure_course_dirs(bad_course, data_dir=tmp_path)
