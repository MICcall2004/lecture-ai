import json
from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from lecture_ai import timetable
from lecture_ai.api import create_app
from lecture_ai.notes import llm
from lecture_ai.timetable import extract_timetable, load_timetable, parse_timetable, save_timetable


def test_get_timetable_before_save_returns_empty(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))

    response = client.get("/api/timetable")

    assert response.status_code == 200
    assert response.json() == {"courses": [], "term": None}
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

    expected = {**payload, "term": None}

    assert put_res.status_code == 200
    assert put_res.json() == expected

    get_res = client.get("/api/timetable")
    assert get_res.status_code == 200
    assert get_res.json() == expected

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

    assert client.get("/api/timetable").json() == {**second_payload, "term": None}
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
    assert cleared.json() == {"courses": [], "term": None}
    assert client.get("/api/timetable").json() == {"courses": [], "term": None}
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
def test_load_timetable_raises_and_get_returns_500_on_invalid_file(
    tmp_path: Path, raw_content: str
) -> None:
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    path = data_dir / "timetable.json"
    path.write_text(raw_content, encoding="utf-8")

    with pytest.raises(ValueError):
        load_timetable(data_dir)

    client = TestClient(create_app(data_dir=data_dir), raise_server_exceptions=False)
    response = client.get("/api/timetable")

    assert response.status_code == 500
    assert path.read_text(encoding="utf-8") == raw_content


def test_load_timetable_raises_and_get_returns_500_when_unreadable(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    (data_dir / "timetable.json").mkdir(parents=True)

    with pytest.raises(OSError):
        load_timetable(data_dir)

    client = TestClient(create_app(data_dir=data_dir), raise_server_exceptions=False)
    assert client.get("/api/timetable").status_code == 500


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

    assert load_timetable(data_dir) == {**initial, "term": None}
    assert [p.name for p in data_dir.iterdir() if p.is_file()] == ["timetable.json"]


def test_parse_timetable_merges_same_title_drops_invalid_and_clears_bad_course() -> None:
    payload = [
        {
            "title": "운영체제",
            "course": "operating-systems",
            "day": 0,
            "start": "09:00",
            "end": "10:15",
        },
        {
            "title": "운영체제",
            "course": "operating-systems",
            "day": 2,
            "start": "09:00",
            "end": "10:15",
        },
        {
            "title": "운영체제",
            "course": "operating-systems",
            "day": 4,
            "start": "11:00",
            "end": "10:00",
        },
        {
            "title": "알고리즘",
            "course": "Algorithms_1",
            "day": 1,
            "start": "13:00",
            "end": "14:15",
        },
        {
            "title": "데이터베이스",
            "course": "databases",
            "day": 7,
            "start": "13:00",
            "end": "14:15",
        },
        {
            "title": "   ",
            "course": "blank",
            "day": 3,
            "start": "10:00",
            "end": "11:00",
        },
        "not-a-dict",
    ]

    result = parse_timetable(json.dumps(payload, ensure_ascii=False))

    assert result == [
        {
            "course": "operating-systems",
            "title": "운영체제",
            "slots": [
                {"day": 0, "start": "09:00", "end": "10:15"},
                {"day": 2, "start": "09:00", "end": "10:15"},
            ],
        },
        {
            "course": "",
            "title": "알고리즘",
            "slots": [{"day": 1, "start": "13:00", "end": "14:15"}],
        },
    ]


@pytest.mark.parametrize("raw", ["not json", "{}", "123", "null"])
def test_parse_timetable_returns_empty_for_non_array_or_invalid_json(raw: str) -> None:
    assert parse_timetable(raw) == []


def test_extract_timetable_calls_generate_json_and_parses_result(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    image_path = tmp_path / "schedule.png"
    image_path.write_bytes(b"png-bytes")
    captured: dict[str, object] = {}

    def fake_generate_json(
        prompt: str, documents: list[Path], schema: dict[str, object]
    ) -> str:
        captured["prompt"] = prompt
        captured["documents"] = documents
        captured["schema"] = schema
        return json.dumps(
            [
                {
                    "title": "운영체제",
                    "course": "operating-systems",
                    "day": 0,
                    "start": "09:00",
                    "end": "10:15",
                }
            ],
            ensure_ascii=False,
        )

    monkeypatch.setattr(llm, "generate_json", fake_generate_json)

    result = extract_timetable(image_path)

    assert captured["prompt"] == timetable.TIMETABLE_PROMPT_PATH.read_text(encoding="utf-8")
    assert captured["documents"] == [image_path]
    assert captured["schema"] == timetable.TIMETABLE_SCHEMA
    assert result == [
        {
            "course": "operating-systems",
            "title": "운영체제",
            "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
        }
    ]


def test_extract_timetable_endpoint_returns_courses_without_writing_data_dir_or_temp(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data_dir = tmp_path / "data"
    expected = [
        {
            "course": "operating-systems",
            "title": "운영체제",
            "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
        }
    ]
    captured: dict[str, object] = {}

    def fake_extract(image_path: Path) -> list[dict]:
        captured["path"] = image_path
        captured["exists_during_call"] = image_path.is_file()
        captured["content"] = image_path.read_bytes()
        return expected

    monkeypatch.setattr(timetable, "extract_timetable", fake_extract)
    client = TestClient(create_app(data_dir=data_dir))

    response = client.post(
        "/api/timetable/extract",
        files={"file": ("schedule.png", b"fake-png", "image/png")},
    )

    assert response.status_code == 200
    assert response.json() == {"courses": expected}
    assert captured["exists_during_call"] is True
    assert captured["content"] == b"fake-png"
    temp_path = captured["path"]
    assert isinstance(temp_path, Path)
    assert temp_path.suffix == ".png"
    assert not temp_path.exists()
    assert not data_dir.exists()


def test_extract_timetable_endpoint_rejects_gif_and_oversized_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data_dir = tmp_path / "data"
    called = False

    def fake_extract(image_path: Path) -> list[dict]:
        nonlocal called
        called = True
        return []

    monkeypatch.setattr(timetable, "extract_timetable", fake_extract)
    client = TestClient(create_app(data_dir=data_dir))

    gif_res = client.post(
        "/api/timetable/extract",
        files={"file": ("schedule.gif", b"GIF89a", "image/gif")},
    )
    assert gif_res.status_code == 400

    oversized_res = client.post(
        "/api/timetable/extract",
        files={"file": ("schedule.jpg", b"a" * (10 * 1024 * 1024 + 1), "image/jpeg")},
    )
    assert oversized_res.status_code == 413
    assert called is False
    assert not data_dir.exists()


def test_extract_timetable_endpoint_returns_502_and_cleans_temp_on_failure(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data_dir = tmp_path / "data"
    captured: dict[str, Path] = {}

    def fail_extract(image_path: Path) -> list[dict]:
        captured["path"] = image_path
        raise RuntimeError("gemini failed")

    monkeypatch.setattr(timetable, "extract_timetable", fail_extract)
    client = TestClient(create_app(data_dir=data_dir))

    response = client.post(
        "/api/timetable/extract",
        files={"file": ("schedule.jpeg", b"fake-jpeg", "image/jpeg")},
    )

    assert response.status_code == 502
    assert not captured["path"].exists()
    assert not data_dir.exists()


def test_load_timetable_without_term_key_returns_null_term(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    data_dir.mkdir()
    legacy = {
        "courses": [
            {
                "course": "os",
                "title": "운영체제",
                "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
            }
        ]
    }
    (data_dir / "timetable.json").write_text(json.dumps(legacy, ensure_ascii=False), encoding="utf-8")
    expected = {**legacy, "term": None}

    assert load_timetable(data_dir) == expected

    client = TestClient(create_app(data_dir=data_dir))
    response = client.get("/api/timetable")

    assert response.status_code == 200
    assert response.json() == expected


@pytest.mark.parametrize(
    "term",
    [
        {"start": "2026-09-01", "end": "2026-12-20"},
        {"start": "2026-09-01", "end": "2026-09-01"},
    ],
)
def test_put_timetable_with_term_persists_and_returns_same(
    tmp_path: Path, term: dict[str, str]
) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))
    payload = {
        "courses": [
            {
                "course": "operating-systems",
                "title": "운영체제",
                "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
            }
        ],
        "term": term,
    }

    put_res = client.put("/api/timetable", json=payload)

    assert put_res.status_code == 200
    assert put_res.json() == payload

    get_res = client.get("/api/timetable")
    assert get_res.status_code == 200
    assert get_res.json() == payload
    assert json.loads((data_dir / "timetable.json").read_text(encoding="utf-8")) == payload


def test_put_timetable_rejects_end_before_start_without_creating_or_modifying_file(
    tmp_path: Path,
) -> None:
    empty_dir = tmp_path / "empty-data"
    empty_client = TestClient(create_app(data_dir=empty_dir))
    invalid_payload = {
        "courses": [],
        "term": {"start": "2026-12-20", "end": "2026-09-01"},
    }

    first_res = empty_client.put("/api/timetable", json=invalid_payload)

    assert first_res.status_code == 422
    assert not empty_dir.exists()

    existing_dir = tmp_path / "existing-data"
    existing_client = TestClient(create_app(data_dir=existing_dir))
    valid_payload = {
        "courses": [
            {
                "course": "os",
                "title": "운영체제",
                "slots": [{"day": 0, "start": "09:00", "end": "10:15"}],
            }
        ],
        "term": {"start": "2026-09-01", "end": "2026-12-20"},
    }
    assert existing_client.put("/api/timetable", json=valid_payload).status_code == 200
    before_text = (existing_dir / "timetable.json").read_text(encoding="utf-8")

    second_res = existing_client.put("/api/timetable", json=invalid_payload)

    assert second_res.status_code == 422
    assert (existing_dir / "timetable.json").read_text(encoding="utf-8") == before_text
    assert existing_client.get("/api/timetable").json() == valid_payload


@pytest.mark.parametrize(
    "term",
    [
        {"start": "2026-09-01"},
        {"end": "2026-12-20"},
        {"start": "2026-09-01", "end": None},
        {"start": None, "end": "2026-12-20"},
    ],
)
def test_put_timetable_rejects_partial_term(tmp_path: Path, term: dict) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))

    response = client.put("/api/timetable", json={"courses": [], "term": term})

    assert response.status_code == 422
    assert not data_dir.exists()
