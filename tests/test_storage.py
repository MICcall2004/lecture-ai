"""storage.py 경로 규칙 테스트."""

from pathlib import Path

import pytest

from lecture_ai.storage import (
    DEFAULT_DATA_DIR,
    SUBDIRS,
    course_dir,
    ensure_course_dirs,
    get_dir,
    list_pdfs,
    move_to_trash,
    write_text_atomic,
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


def test_move_to_trash_preserves_relative_paths_and_skips_missing(tmp_path: Path):
    data_dir = tmp_path / "data"
    ensure_course_dirs("os", data_dir)
    audio = data_dir / "os" / "audio" / "2026-12-25-1.m4a"
    audio.write_bytes(b"sound")
    img_dir = data_dir / "os" / "exam_images" / "exam"
    img_dir.mkdir(parents=True)
    (img_dir / "1.jpg").write_bytes(b"jpg")
    missing = data_dir / "os" / "notes" / "missing.md"

    move_to_trash([audio, img_dir, missing], data_dir)

    assert not audio.exists()
    assert not img_dir.exists()
    stamps = list((data_dir / ".trash").iterdir())
    assert len(stamps) == 1
    assert (stamps[0] / "os" / "audio" / "2026-12-25-1.m4a").read_bytes() == b"sound"
    assert (stamps[0] / "os" / "exam_images" / "exam" / "1.jpg").read_bytes() == b"jpg"


def test_move_to_trash_does_not_create_trash_when_all_missing(tmp_path: Path):
    data_dir = tmp_path / "data"
    data_dir.mkdir()

    move_to_trash([data_dir / "missing.md"], data_dir)

    assert not (data_dir / ".trash").exists()


def test_list_pdfs_returns_case_insensitive_pdfs_sorted_by_name(tmp_path: Path):
    for name in ("a.pdf", "Slides.PDF", "b.Pdf"):
        (tmp_path / name).write_bytes(b"%PDF")

    result = list_pdfs(tmp_path)

    assert [p.name for p in result] == ["Slides.PDF", "a.pdf", "b.Pdf"]


def test_list_pdfs_skips_hidden_non_pdf_and_directories(tmp_path: Path):
    (tmp_path / "keep.pdf").write_bytes(b"%PDF")
    (tmp_path / ".hidden.pdf").write_bytes(b"%PDF")
    (tmp_path / "memo.txt").write_text("memo", encoding="utf-8")
    (tmp_path / "folder.pdf").mkdir()

    result = list_pdfs(tmp_path)

    assert [p.name for p in result] == ["keep.pdf"]


def test_list_pdfs_returns_empty_when_dir_missing(tmp_path: Path):
    assert list_pdfs(tmp_path / "missing") == []


def test_write_text_atomic_saves_korean_text(tmp_path: Path):
    target = tmp_path / "note.md"
    content = "# 운영체제 강의노트\n가상 메모리와 페이지 폴트\n"

    write_text_atomic(target, content)

    assert target.read_text(encoding="utf-8") == content
    assert [p.name for p in tmp_path.iterdir()] == ["note.md"]


def test_write_text_atomic_leaves_no_files_when_replace_fails(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    target = tmp_path / "note.md"
    seen_tmp: list[Path] = []

    def fail_replace(self: Path, dest: Path) -> Path:
        seen_tmp.append(self)
        raise OSError("rename failed")

    monkeypatch.setattr(Path, "replace", fail_replace)

    with pytest.raises(OSError, match="rename failed"):
        write_text_atomic(target, "새 내용")

    assert len(seen_tmp) == 1
    assert seen_tmp[0].parent == tmp_path
    assert seen_tmp[0].name.startswith(".")
    assert seen_tmp[0].name.endswith(".tmp")
    assert not target.exists()
    assert list(tmp_path.iterdir()) == []


def test_write_text_atomic_keeps_existing_file_on_failure(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    target = tmp_path / "note.md"
    target.write_text("기존 내용", encoding="utf-8")

    def fail_replace(self: Path, dest: Path) -> Path:
        raise OSError("disk full")

    monkeypatch.setattr(Path, "replace", fail_replace)

    with pytest.raises(OSError, match="disk full"):
        write_text_atomic(target, "덮어쓸 내용")

    assert target.read_text(encoding="utf-8") == "기존 내용"
    assert [p.name for p in tmp_path.iterdir()] == ["note.md"]
