from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from lecture_ai.api import create_app
from lecture_ai.timetable import load_timetable, save_timetable


def test_get_timetable_before_save_returns_empty(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))

    response = client.get("/api/timetable")

    assert response.status_code == 200
    assert response.json() == {"courses": []}
    assert not data_dir.exists()


def test_put_timetable_saves_returns_same_and_creates_course_dirs(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))
    payload = {
        "courses": [
            {
                "course": "operating-systems",
                "title": "운영체제",
                "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
            }
        ]
    }

    put_res = client.put("/api/timetable", json=payload)

    assert put_res.status_code == 200
    assert put_res.json() == payload

    get_res = client.get("/api/timetable")
    assert get_res.status_code == 200
    assert get_res.json() == payload

    for subdir in ("audio", "transcripts", "notes", "materials"):
        assert (data_dir / "operating-systems" / subdir).is_dir()

    raw_text = (data_dir / "timetable.json").read_text(encoding="utf-8")
    assert "운영체제" in raw_text
    assert [p.name for p in data_dir.iterdir() if p.is_file()] == ["timetable.json"]


def test_put_timetable_invalid_course_id_creates_nothing(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))
    payload = {
        "courses": [
            {
                "course": "operating-systems",
                "title": "운영체제",
                "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
            },
            {
                "course": "운영체제",
                "title": "운영체제2",
                "slots": [{"day": 2, "start": "13:00", "end": "14:15"}],
            },
        ]
    }

    response = client.put("/api/timetable", json=payload)

    assert response.status_code == 422
    assert not data_dir.exists()
    assert not (data_dir / "operating-systems").exists()
    assert not (data_dir / "timetable.json").exists()


@pytest.mark.parametrize(
    "start,end",
    [
        ("10:00", "10:00"),
        ("10:15", "09:00"),
    ],
)
def test_put_timetable_rejects_end_not_after_start(
    tmp_path: Path, start: str, end: str
) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))
    payload = {
        "courses": [
            {
                "course": "os",
                "title": "운영체제",
                "slots": [{"day": 0, "start": start, "end": end}],
            }
        ]
    }

    response = client.put("/api/timetable", json=payload)

    assert response.status_code == 422
    assert not data_dir.exists()


def test_put_timetable_rejects_duplicate_course(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))
    payload = {
        "courses": [
            {
                "course": "os",
                "title": "운영체제",
                "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
            },
            {
                "course": "os",
                "title": "운영체제 실습",
                "slots": [{"day": 2, "start": "13:00", "end": "14:15"}],
            },
        ]
    }

    response = client.put("/api/timetable", json=payload)

    assert response.status_code == 422
    assert not data_dir.exists()


def test_second_put_replaces_timetable_and_keeps_removed_course_dir(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))
    first_payload = {
        "courses": [
            {
                "course": "operating-systems",
                "title": "운영체제",
                "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
            },
            {
                "course": "algorithms",
                "title": "알고리즘",
                "slots": [{"day": 1, "start": "10:30", "end": "11:45"}],
            },
        ]
    }
    second_payload = {
        "courses": [
            {
                "course": "databases",
                "title": "데이터베이스",
                "slots": [{"day": 3, "start": "14:00", "end": "15:15"}],
            }
        ]
    }

    assert client.put("/api/timetable", json=first_payload).status_code == 200
    assert client.put("/api/timetable", json=second_payload).status_code == 200

    assert client.get("/api/timetable").json() == second_payload
    for course in ("operating-systems", "algorithms", "databases"):
        for subdir in ("audio", "transcripts", "notes", "materials"):
            assert (data_dir / course / subdir).is_dir()


def test_put_timetable_allows_empty_courses(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))
    initial = {
        "courses": [
            {
                "course": "os",
                "title": "운영체제",
                "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
            }
        ]
    }
    assert client.put("/api/timetable", json=initial).status_code == 200

    cleared = client.put("/api/timetable", json={"courses": []})

    assert cleared.status_code == 200
    assert cleared.json() == {"courses": []}
    assert client.get("/api/timetable").json() == {"courses": []}
    assert (data_dir / "os" / "audio").is_dir()


@pytest.mark.parametrize(
    "payload",
    [
        {"courses": [{"course": "os", "title": "   ", "slots": [{"day": 0, "start": "09:00", "end": "10:00"}]}]},
        {"courses": [{"course": "os", "title": "운영체제", "slots": []}]},
        {"courses": [{"course": "os", "title": "운영체제", "slots": [{"day": -1, "start": "09:00", "end": "10:00"}]}]},
        {"courses": [{"course": "os", "title": "운영체제", "slots": [{"day": 7, "start": "09:00", "end": "10:00"}]}]},
        {"courses": [{"course": "os", "title": "운영체제", "slots": [{"day": True, "start": "09:00", "end": "10:00"}]}]},
        {"courses": [{"course": "os", "title": "운영체제", "slots": [{"day": "0", "start": "09:00", "end": "10:00"}]}]},
        {"courses": [{"course": "os", "title": "운영체제", "slots": [{"day": 0, "start": "9:00", "end": "10:00"}]}]},
        {"courses": [{"course": "os", "title": "운영체제", "slots": [{"day": 0, "start": "09:00", "end": "24:00"}]}]},
        {"courses": [{"course": "os", "title": "운영체제", "slots": [{"day": 0, "start": "09:60", "end": "10:00"}]}]},
        {"courses": [{"course": "os\n", "title": "운영체제", "slots": [{"day": 0, "start": "09:00", "end": "10:00"}]}]},
    ],
)
def test_put_timetable_rejects_invalid_fields(tmp_path: Path, payload: dict) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))

    response = client.put("/api/timetable", json=payload)

    assert response.status_code == 422
    assert not data_dir.exists()


@pytest.mark.parametrize(
    "raw_content",
    [
        "{broken json",
        "[]",
        "{}",
        '{"courses": [{"course": "INVALID", "title": "운영체제", "slots": [{"day": 0, "start": "09:00", "end": "10:00"}]}]}',
        '{"courses": [{"course": "os", "title": "운영체제", "slots": [{"day": 0, "start": "10:00", "end": "09:00"}]}]}',
    ],
)
def test_load_timetable_returns_empty_on_invalid_file(
    tmp_path: Path, raw_content: str
) -> None:
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    (data_dir / "timetable.json").write_text(raw_content, encoding="utf-8")

    assert load_timetable(data_dir) == {"courses": []}


def test_load_timetable_returns_empty_when_unreadable(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    (data_dir / "timetable.json").mkdir(parents=True)

    assert load_timetable(data_dir) == {"courses": []}


def test_save_timetable_cleans_temp_file_on_write_failure(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data_dir = tmp_path / "data"
    initial = {
        "courses": [
            {
                "course": "os",
                "title": "운영체제",
                "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
            }
        ]
    }
    save_timetable(data_dir, initial)

    def fail_replace(self: Path, target: Path) -> Path:
        raise OSError("disk full")

    monkeypatch.setattr(Path, "replace", fail_replace)

    with pytest.raises(OSError, match="disk full"):
        save_timetable(data_dir, {"courses": []})

    assert load_timetable(data_dir) == initial
    assert [p.name for p in data_dir.iterdir() if p.is_file()] == ["timetable.json"]
