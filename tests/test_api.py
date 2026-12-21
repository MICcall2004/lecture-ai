from pathlib import Path

from fastapi.testclient import TestClient

from lecture_ai.api import create_app


def test_list_courses_returns_sorted_directories_only(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    (data_dir / "os").mkdir(parents=True)
    (data_dir / "ml").mkdir(parents=True)
    (data_dir / "jobs.db").write_text("", encoding="utf-8")

    client = TestClient(create_app(data_dir=data_dir))
    response = client.get("/api/courses")

    assert response.status_code == 200
    assert response.json() == ["ml", "os"]


def test_list_courses_returns_empty_when_data_dir_missing(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"

    client = TestClient(create_app(data_dir=data_dir))
    response = client.get("/api/courses")

    assert response.status_code == 200
    assert response.json() == []


def test_create_course_creates_subdirs(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"

    client = TestClient(create_app(data_dir=data_dir))
    response = client.post("/api/courses", json={"name": "ml-2"})

    assert response.status_code == 201
    assert response.json() == {"name": "ml-2"}
    for subdir in ("audio", "transcripts", "notes", "materials"):
        assert (data_dir / "ml-2" / subdir).is_dir()


def test_create_course_rejects_invalid_name(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"

    client = TestClient(create_app(data_dir=data_dir))
    response = client.post("/api/courses", json={"name": "ML 1"})

    assert response.status_code == 422
    assert not (data_dir / "ML 1").exists()
