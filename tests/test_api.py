from datetime import date, timedelta
import json
from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from lecture_ai import api, jobs, storage, timetable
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


def test_upload_lecture_saves_audio_and_queues_job(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    client = TestClient(create_app(data_dir=data_dir))

    response = client.post(
        "/api/courses/os/lectures",
        files={"file": ("a.m4a", b"abc", "audio/mp4")},
    )

    expected_id = f"{date.today()}-1"
    assert response.status_code == 201
    assert response.json() == {"id": expected_id}
    assert (data_dir / "os" / "audio" / f"{expected_id}.m4a").read_bytes() == b"abc"
    queued = jobs.list_jobs("os", db_path=data_dir / "jobs.db")
    assert len(queued) == 1
    assert queued[0]["kind"] == "lecture"
    assert queued[0]["target"] == expected_id
    assert queued[0]["status"] == "queued"


def test_upload_second_lecture_same_day_increments_id(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    client = TestClient(create_app(data_dir=data_dir))

    first = client.post("/api/courses/os/lectures", files={"file": ("a.m4a", b"1")})
    second = client.post("/api/courses/os/lectures", files={"file": ("b.mp3", b"2")})

    assert first.status_code == 201
    assert second.status_code == 201
    assert second.json() == {"id": f"{date.today()}-2"}


def test_upload_lecture_with_lecture_date(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    client = TestClient(create_app(data_dir=data_dir))

    response = client.post(
        "/api/courses/os/lectures",
        files={"file": ("a.m4a", b"abc")},
        data={"lecture_date": "2026-12-14"},
    )

    assert response.status_code == 201
    assert response.json() == {"id": "2026-12-14-1"}
    assert (data_dir / "os" / "audio" / "2026-12-14-1.m4a").read_bytes() == b"abc"
    queued = jobs.list_jobs("os", db_path=data_dir / "jobs.db")
    assert len(queued) == 1
    assert queued[0]["target"] == "2026-12-14-1"


def test_upload_lecture_skips_id_used_by_old_note_or_transcript(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    (data_dir / "os" / "notes" / "2026-12-14-1.md").write_text("# 옛 노트", encoding="utf-8")
    client = TestClient(create_app(data_dir=data_dir))

    first = client.post(
        "/api/courses/os/lectures",
        files={"file": ("a.m4a", b"1")},
        data={"lecture_date": "2026-12-14"},
    )

    assert first.status_code == 201
    assert first.json() == {"id": "2026-12-14-2"}

    (data_dir / "os" / "transcripts" / "2026-12-14-3.json").write_text("{}", encoding="utf-8")
    second = client.post(
        "/api/courses/os/lectures",
        files={"file": ("b.m4a", b"2")},
        data={"lecture_date": "2026-12-14"},
    )

    assert second.status_code == 201
    assert second.json() == {"id": "2026-12-14-4"}


def test_upload_lecture_rejects_future_date_without_creating_file(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    audio_dir = data_dir / "os" / "audio"
    client = TestClient(create_app(data_dir=data_dir))
    future_date = (date.today() + timedelta(days=1)).isoformat()

    response = client.post(
        "/api/courses/os/lectures",
        files={"file": ("a.m4a", b"abc")},
        data={"lecture_date": future_date},
    )

    assert response.status_code == 422
    assert list(audio_dir.iterdir()) == []
    assert jobs.list_jobs("os", db_path=data_dir / "jobs.db") == []


def test_upload_lecture_rejects_invalid_extension_and_oversized_file(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    audio_dir = data_dir / "os" / "audio"
    client = TestClient(create_app(data_dir=data_dir))

    bad_ext = client.post("/api/courses/os/lectures", files={"file": ("a.txt", b"hi")})
    assert bad_ext.status_code == 400
    assert list(audio_dir.iterdir()) == []

    monkeypatch.setattr(api, "MAX_UPLOAD_BYTES", 3)
    too_big = client.post("/api/courses/os/lectures", files={"file": ("a.m4a", b"1234")})
    assert too_big.status_code == 413
    assert list(audio_dir.iterdir()) == []

    missing = client.post("/api/courses/missing/lectures", files={"file": ("a.m4a", b"1")})
    assert missing.status_code == 404


def test_list_lectures_combines_jobs_and_notes(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    audio_dir = data_dir / "os" / "audio"
    notes_dir = data_dir / "os" / "notes"
    db_path = data_dir / "jobs.db"

    (audio_dir / ".DS_Store").write_bytes(b"")
    (audio_dir / "2026-12-25-3.m4a").write_bytes(b"a")
    (audio_dir / "2026-12-25-2.m4a").write_bytes(b"b")
    (audio_dir / "2026-12-25-1.m4a").write_bytes(b"c")
    (notes_dir / "2026-12-25-2.md").write_text("# 운영체제 개요\n\n내용", encoding="utf-8")

    job_id = jobs.add_job("os", "lecture", "2026-12-25-3", db_path=db_path)
    jobs.set_status(job_id, "failed", error="STT 실패", db_path=db_path)

    client = TestClient(create_app(data_dir=data_dir))
    response = client.get("/api/courses/os/lectures")

    assert response.status_code == 200
    assert response.json() == [
        {
            "id": "2026-12-25-3",
            "date": "2026-12-25",
            "title": None,
            "status": "failed",
            "error": "STT 실패",
        },
        {
            "id": "2026-12-25-2",
            "date": "2026-12-25",
            "title": "운영체제 개요",
            "status": "done",
            "error": None,
        },
        {
            "id": "2026-12-25-1",
            "date": "2026-12-25",
            "title": None,
            "status": "failed",
            "error": "처리 기록 없음",
        },
    ]
    assert client.get("/api/courses/missing/lectures").status_code == 404


def test_retry_lecture_and_get_note(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    (data_dir / "os" / "audio" / "2026-12-25-1.m4a").write_bytes(b"a")
    markdown = "# 운영체제 개요\n\n본문"
    (data_dir / "os" / "notes" / "2026-12-25-1.md").write_text(markdown, encoding="utf-8")

    client = TestClient(create_app(data_dir=data_dir))

    retry = client.post("/api/courses/os/lectures/2026-12-25-1/retry")
    assert retry.status_code == 202
    assert retry.json() == {"id": "2026-12-25-1"}
    queued = jobs.list_jobs("os", db_path=data_dir / "jobs.db")
    assert len(queued) == 1
    assert queued[0]["status"] == "queued"
    assert client.post("/api/courses/os/lectures/unknown/retry").status_code == 404

    note = client.get("/api/courses/os/lectures/2026-12-25-1/note")
    assert note.status_code == 200
    assert note.json() == {"title": "운영체제 개요", "markdown": markdown}
    assert client.get("/api/courses/os/lectures/unknown/note").status_code == 404


def test_upload_lecture_removes_file_when_add_job_fails(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    audio_dir = data_dir / "os" / "audio"

    def fail_add_job(*args, **kwargs):
        raise RuntimeError("db error")

    monkeypatch.setattr(jobs, "add_job", fail_add_job)
    client = TestClient(create_app(data_dir=data_dir))

    with pytest.raises(RuntimeError, match="db error"):
        client.post("/api/courses/os/lectures", files={"file": ("a.m4a", b"abc")})

    assert list(audio_dir.iterdir()) == []


def test_upload_and_list_materials(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    client = TestClient(create_app(data_dir=data_dir))

    assert client.get("/api/courses/os/materials").json() == []

    response = client.post(
        "/api/courses/os/materials",
        files={"file": ("week1.pdf", b"%PDF-1.4", "application/pdf")},
    )

    assert response.status_code == 201
    assert response.json() == {"name": "week1.pdf"}
    assert (data_dir / "os" / "materials" / "week1.pdf").read_bytes() == b"%PDF-1.4"

    listed = client.get("/api/courses/os/materials")
    assert listed.status_code == 200
    assert listed.json() == ["week1.pdf"]


def test_upload_material_rejects_invalid_extension_and_oversized(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    materials_dir = data_dir / "os" / "materials"
    client = TestClient(create_app(data_dir=data_dir))

    bad_ext = client.post("/api/courses/os/materials", files={"file": ("a.txt", b"hi")})
    assert bad_ext.status_code == 400
    assert list(materials_dir.iterdir()) == []

    monkeypatch.setattr(api, "MAX_UPLOAD_BYTES", 3)
    too_big = client.post("/api/courses/os/materials", files={"file": ("big.pdf", b"1234")})
    assert too_big.status_code == 413
    assert list(materials_dir.iterdir()) == []


def test_upload_material_duplicate_returns_409(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    materials_dir = data_dir / "os" / "materials"
    client = TestClient(create_app(data_dir=data_dir))

    first = client.post("/api/courses/os/materials", files={"file": ("week1.pdf", b"first")})
    second = client.post("/api/courses/os/materials", files={"file": ("week1.pdf", b"second")})

    assert first.status_code == 201
    assert second.status_code == 409
    assert (materials_dir / "week1.pdf").read_bytes() == b"first"


def test_upload_material_strips_path_traversal(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    client = TestClient(create_app(data_dir=data_dir))

    response = client.post(
        "/api/courses/os/materials",
        files={"file": ("../evil.pdf", b"%PDF")},
    )

    assert response.status_code == 201
    assert response.json() == {"name": "evil.pdf"}
    assert (data_dir / "os" / "materials" / "evil.pdf").is_file()
    assert not (data_dir / "os" / "evil.pdf").exists()


def test_materials_missing_course_returns_404(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))

    assert client.get("/api/courses/missing/materials").status_code == 404
    assert (
        client.post("/api/courses/missing/materials", files={"file": ("week1.pdf", b"pdf")}).status_code
        == 404
    )


def test_create_exam_generates_unique_names_and_queues_jobs(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    (data_dir / "os" / "notes" / "2026-12-25-1.md").write_text("# 노트", encoding="utf-8")
    client = TestClient(create_app(data_dir=data_dir))

    today = date.today()
    expected_names = ["exam", f"exam-{today}", f"exam-{today}-2"]
    for expected in expected_names:
        response = client.post("/api/courses/os/exams")
        assert response.status_code == 202
        assert response.json() == {"name": expected}

    queued = jobs.list_jobs("os", db_path=data_dir / "jobs.db")
    assert [(job["kind"], job["target"], job["status"]) for job in queued] == [
        ("exam", name, "queued") for name in expected_names
    ]


def test_create_exam_rejects_missing_notes_or_course(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    client = TestClient(create_app(data_dir=data_dir))

    no_notes = client.post("/api/courses/os/exams")
    assert no_notes.status_code == 400
    assert no_notes.json()["detail"] == "노트가 없습니다."
    assert jobs.list_jobs("os", db_path=data_dir / "jobs.db") == []

    assert client.post("/api/courses/missing/exams").status_code == 404
    assert client.get("/api/courses/missing/exams").status_code == 404


def test_list_exams_combines_files_and_jobs(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    (data_dir / "os" / "exam.md").write_text("# 시험공부", encoding="utf-8")
    db_path = data_dir / "jobs.db"
    job_id = jobs.add_job("os", "exam", "exam-2026-12-27", db_path=db_path)
    jobs.set_status(job_id, "failed", error="LLM 실패", db_path=db_path)

    client = TestClient(create_app(data_dir=data_dir))
    response = client.get("/api/courses/os/exams")

    assert response.status_code == 200
    assert response.json() == [
        {"name": "exam-2026-12-27", "status": "failed", "error": "LLM 실패"},
        {"name": "exam", "status": "done", "error": None},
    ]


def test_get_exam_returns_markdown_and_rejects_invalid_names(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    markdown = "# 시험공부\n\n핵심 정리"
    (data_dir / "os" / "exam.md").write_text(markdown, encoding="utf-8")
    (data_dir / "os" / "notes.md").write_text("not an exam", encoding="utf-8")
    client = TestClient(create_app(data_dir=data_dir))

    ok = client.get("/api/courses/os/exams/exam")
    assert ok.status_code == 200
    assert ok.json() == {"name": "exam", "markdown": markdown, "quiz": None}

    assert client.get("/api/courses/os/exams/notes").status_code == 404
    assert client.get("/api/courses/os/exams/exam-x").status_code == 404


def test_get_exam_returns_quiz_or_null_when_unreadable(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    (data_dir / "os" / "exam.md").write_text("# 시험공부", encoding="utf-8")
    quiz_dir = data_dir / "os" / "exam_quizzes"
    quiz_dir.mkdir()
    quiz_data = [
        {
            "question": "문제",
            "options": ["1", "2", "3", "4"],
            "answer": 0,
            "explanation": "해설",
        }
    ]
    (quiz_dir / "exam.json").write_text(json.dumps(quiz_data, ensure_ascii=False), encoding="utf-8")
    client = TestClient(create_app(data_dir=data_dir))

    ok = client.get("/api/courses/os/exams/exam")
    assert ok.status_code == 200
    assert ok.json() == {"name": "exam", "markdown": "# 시험공부", "quiz": quiz_data}

    (quiz_dir / "exam.json").write_text("{broken json", encoding="utf-8")
    broken = client.get("/api/courses/os/exams/exam")
    assert broken.status_code == 200
    assert broken.json()["quiz"] is None

    (quiz_dir / "exam.json").write_text('{"not": "list"}', encoding="utf-8")
    non_list = client.get("/api/courses/os/exams/exam")
    assert non_list.status_code == 200
    assert non_list.json()["quiz"] is None


def test_get_exam_image_returns_jpeg(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    image_dir = data_dir / "os" / "exam_images" / "exam"
    image_dir.mkdir(parents=True)
    (image_dir / "1.jpg").write_bytes(b"\xff\xd8\xff\xd9")
    client = TestClient(create_app(data_dir=data_dir))

    response = client.get("/api/courses/os/exam_images/exam/1.jpg")

    assert response.status_code == 200
    assert response.headers["content-type"] == "image/jpeg"
    assert response.content == b"\xff\xd8\xff\xd9"


def test_get_exam_image_returns_404_for_missing_or_invalid(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    bad_dir = data_dir / "os" / "exam_images" / "notes"
    bad_dir.mkdir(parents=True)
    (bad_dir / "1.jpg").write_bytes(b"\xff\xd8\xff\xd9")
    client = TestClient(create_app(data_dir=data_dir))

    missing_image = client.get("/api/courses/os/exam_images/exam/1.jpg")
    invalid_name = client.get("/api/courses/os/exam_images/notes/1.jpg")
    missing_course = client.get("/api/courses/missing/exam_images/exam/1.jpg")

    assert missing_image.status_code == 404
    assert missing_image.json()["detail"] == "그림을 찾을 수 없습니다."
    assert invalid_name.status_code == 404
    assert invalid_name.json()["detail"] == "그림을 찾을 수 없습니다."
    assert missing_course.status_code == 404
    assert missing_course.json()["detail"] == "과목을 찾을 수 없습니다."


def test_serves_built_web_dist_without_shadowing_api(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    (data_dir / "os").mkdir(parents=True)
    web_dist = tmp_path / "dist"
    (web_dist / "assets").mkdir(parents=True)
    (web_dist / "index.html").write_text("<h1>lecture-ai</h1>", encoding="utf-8")
    (web_dist / "assets" / "app.js").write_text("console.log('ok');", encoding="utf-8")

    client = TestClient(create_app(data_dir=data_dir, web_dist=web_dist))

    index = client.get("/")
    assert index.status_code == 200
    assert "<h1>lecture-ai</h1>" in index.text

    asset = client.get("/assets/app.js")
    assert asset.status_code == 200
    assert "console.log('ok');" in asset.text

    courses = client.get("/api/courses")
    assert courses.status_code == 200
    assert courses.json() == ["os"]


def test_skips_web_mount_when_index_html_missing(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    web_dist = tmp_path / "empty-dist"
    web_dist.mkdir()

    client = TestClient(create_app(data_dir=data_dir, web_dist=web_dist))

    assert client.get("/").status_code == 404
    courses = client.get("/api/courses")
    assert courses.status_code == 200
    assert courses.json() == []


def test_summary_returns_courses_with_lectures_and_counts(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))
    assert client.get("/api/summary").json() == []

    storage.ensure_course_dirs("ml", data_dir)
    storage.ensure_course_dirs("os", data_dir)
    (data_dir / "os" / "audio" / "2026-12-14-1.m4a").write_bytes(b"a")
    (data_dir / "os" / "notes" / "2026-12-14-1.md").write_text("# 프로세스\n\n내용", encoding="utf-8")
    (data_dir / "os" / "materials" / "ch1.pdf").write_bytes(b"%PDF")
    (data_dir / "os" / "materials" / "ch2.pdf").write_bytes(b"%PDF")
    (data_dir / "os" / "materials" / "note.txt").write_text("ignore", encoding="utf-8")
    (data_dir / "os" / "exam.md").write_text("# 시험", encoding="utf-8")
    jobs.add_job("os", "exam", "exam-2026-12-27", db_path=data_dir / "jobs.db")

    response = client.get("/api/summary")

    assert response.status_code == 200
    assert response.json() == [
        {"name": "ml", "lectures": [], "materials": 0, "exams": 0},
        {
            "name": "os",
            "lectures": [
                {
                    "id": "2026-12-14-1",
                    "date": "2026-12-14",
                    "title": "프로세스",
                    "status": "done",
                    "error": None,
                }
            ],
            "materials": 2,
            "exams": 2,
        },
    ]
    assert client.get("/api/courses").json() == ["ml", "os"]


def _trash_stamps(data_dir: Path) -> list[Path]:
    trash = data_dir / ".trash"
    return sorted(trash.iterdir()) if trash.is_dir() else []


def test_delete_lecture_moves_files_to_trash_and_clears_jobs(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    db_path = data_dir / "jobs.db"

    (data_dir / "os" / "audio" / "2026-12-25-1.m4a").write_bytes(b"a1")
    (data_dir / "os" / "transcripts" / "2026-12-25-1.json").write_text("{}", encoding="utf-8")
    (data_dir / "os" / "notes" / "2026-12-25-1.md").write_text("# 1강", encoding="utf-8")
    (data_dir / "os" / "audio" / "intro.m4a").write_bytes(b"intro")
    (data_dir / "os" / "audio" / "2026-12-25-2.m4a").write_bytes(b"a2")
    (data_dir / "os" / "notes" / "2026-12-25-2.md").write_text("# 2강", encoding="utf-8")

    job1 = jobs.add_job("os", "lecture", "2026-12-25-1", db_path=db_path)
    jobs.set_status(job1, "done", db_path=db_path)
    job2 = jobs.add_job("os", "lecture", "2026-12-25-2", db_path=db_path)
    jobs.set_status(job2, "done", db_path=db_path)

    client = TestClient(create_app(data_dir=data_dir))

    res = client.delete("/api/courses/os/lectures/2026-12-25-1")
    assert res.status_code == 204
    assert res.content == b""

    stamps = _trash_stamps(data_dir)
    assert len(stamps) == 1
    assert (stamps[0] / "os" / "audio" / "2026-12-25-1.m4a").read_bytes() == b"a1"
    assert (stamps[0] / "os" / "transcripts" / "2026-12-25-1.json").read_text(encoding="utf-8") == "{}"
    assert (stamps[0] / "os" / "notes" / "2026-12-25-1.md").read_text(encoding="utf-8") == "# 1강"
    assert not (data_dir / "os" / "audio" / "2026-12-25-1.m4a").exists()
    assert not (data_dir / "os" / "transcripts" / "2026-12-25-1.json").exists()
    assert not (data_dir / "os" / "notes" / "2026-12-25-1.md").exists()

    remaining_jobs = jobs.list_jobs("os", db_path=db_path)
    assert [j["target"] for j in remaining_jobs] == ["2026-12-25-2"]

    assert [item["id"] for item in client.get("/api/courses/os/lectures").json()] == [
        "intro",
        "2026-12-25-2",
    ]
    assert (data_dir / "os" / "audio" / "2026-12-25-2.m4a").is_file()
    assert (data_dir / "os" / "notes" / "2026-12-25-2.md").is_file()

    non_date_res = client.delete("/api/courses/os/lectures/intro")
    assert non_date_res.status_code == 204
    assert [item["id"] for item in client.get("/api/courses/os/lectures").json()] == [
        "2026-12-25-2",
    ]


def test_delete_exam_moves_all_artifacts_and_deletes_failed_job_only_exam(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    db_path = data_dir / "jobs.db"

    (data_dir / "os" / "exam.md").write_text("# 시험", encoding="utf-8")
    img_dir = data_dir / "os" / "exam_images" / "exam"
    img_dir.mkdir(parents=True)
    (img_dir / "1.jpg").write_bytes(b"img")
    quiz_dir = data_dir / "os" / "exam_quizzes"
    quiz_dir.mkdir()
    (quiz_dir / "exam.json").write_text("[]", encoding="utf-8")
    done_id = jobs.add_job("os", "exam", "exam", db_path=db_path)
    jobs.set_status(done_id, "done", db_path=db_path)

    failed_id = jobs.add_job("os", "exam", "exam-2026-12-27", db_path=db_path)
    jobs.set_status(failed_id, "failed", error="LLM 실패", db_path=db_path)

    client = TestClient(create_app(data_dir=data_dir))

    res = client.delete("/api/courses/os/exams/exam")
    assert res.status_code == 204
    stamps = _trash_stamps(data_dir)
    assert len(stamps) == 1
    assert (stamps[0] / "os" / "exam.md").read_text(encoding="utf-8") == "# 시험"
    assert (stamps[0] / "os" / "exam_images" / "exam" / "1.jpg").read_bytes() == b"img"
    assert (stamps[0] / "os" / "exam_quizzes" / "exam.json").read_text(encoding="utf-8") == "[]"
    assert not (data_dir / "os" / "exam.md").exists()
    assert not img_dir.exists()
    assert not (quiz_dir / "exam.json").exists()
    assert [item["name"] for item in client.get("/api/courses/os/exams").json()] == [
        "exam-2026-12-27",
    ]

    failed_res = client.delete("/api/courses/os/exams/exam-2026-12-27")
    assert failed_res.status_code == 204
    assert client.get("/api/courses/os/exams").json() == []
    assert jobs.list_jobs("os", db_path=db_path) == []


def test_delete_material_moves_only_target_pdf(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    (data_dir / "os" / "materials" / "week1.pdf").write_bytes(b"%PDF-1")
    (data_dir / "os" / "materials" / "week2.pdf").write_bytes(b"%PDF-2")

    client = TestClient(create_app(data_dir=data_dir))

    res = client.delete("/api/courses/os/materials/week1.pdf")
    assert res.status_code == 204
    stamps = _trash_stamps(data_dir)
    assert len(stamps) == 1
    assert (stamps[0] / "os" / "materials" / "week1.pdf").read_bytes() == b"%PDF-1"
    assert not (data_dir / "os" / "materials" / "week1.pdf").exists()
    assert (data_dir / "os" / "materials" / "week2.pdf").read_bytes() == b"%PDF-2"
    assert client.get("/api/courses/os/materials").json() == ["week2.pdf"]


def test_delete_course_hides_trash_updates_timetable_and_allows_clean_recreate(
    tmp_path: Path,
) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    storage.ensure_course_dirs("ml", data_dir)
    storage.ensure_course_dirs("extra", data_dir)
    db_path = data_dir / "jobs.db"

    (data_dir / "os" / "audio" / "2026-12-25-1.m4a").write_bytes(b"a")
    (data_dir / "os" / "notes" / "2026-12-25-1.md").write_text("# 노트", encoding="utf-8")
    (data_dir / "os" / "exam.md").write_text("# 시험", encoding="utf-8")
    lecture_job = jobs.add_job("os", "lecture", "2026-12-25-1", db_path=db_path)
    jobs.set_status(lecture_job, "done", db_path=db_path)
    exam_job = jobs.add_job("os", "exam", "exam", db_path=db_path)
    jobs.set_status(exam_job, "failed", error="err", db_path=db_path)

    timetable.save_timetable(
        data_dir,
        {
            "courses": [
                {
                    "course": "os",
                    "title": "운영체제",
                    "slots": [{"day": 0, "start": "09:00", "end": "10:30"}],
                },
                {
                    "course": "ml",
                    "title": "기계학습",
                    "slots": [{"day": 1, "start": "11:00", "end": "12:30"}],
                },
            ],
            "term": {"start": "2026-09-01", "end": "2026-12-20"},
        },
    )

    client = TestClient(create_app(data_dir=data_dir))

    res = client.delete("/api/courses/os")
    assert res.status_code == 204
    assert not (data_dir / "os").exists()
    assert client.get("/api/courses").json() == ["extra", "ml"]
    assert client.get("/api/courses/.trash/lectures").status_code == 404
    assert client.get("/api/timetable").json() == {
        "courses": [
            {
                "course": "ml",
                "title": "기계학습",
                "slots": [{"day": 1, "start": "11:00", "end": "12:30"}],
            }
        ],
        "term": {"start": "2026-09-01", "end": "2026-12-20"},
    }

    recreate = client.post("/api/courses", json={"name": "os"})
    assert recreate.status_code == 201
    assert client.get("/api/courses/os/lectures").json() == []
    assert client.get("/api/courses/os/exams").json() == []


def test_delete_course_without_timetable_entry_does_not_create_timetable(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    client = TestClient(create_app(data_dir=data_dir))

    res = client.delete("/api/courses/os")
    assert res.status_code == 204
    assert not (data_dir / "timetable.json").exists()


@pytest.mark.parametrize("status", ["queued", "transcribing", "writing_notes", "writing_exam"])
def test_delete_returns_409_when_course_has_active_job(tmp_path: Path, status: str) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    db_path = data_dir / "jobs.db"

    (data_dir / "os" / "audio" / "2026-12-25-1.m4a").write_bytes(b"a")
    (data_dir / "os" / "materials" / "week1.pdf").write_bytes(b"%PDF")
    (data_dir / "os" / "exam.md").write_text("# 시험", encoding="utf-8")
    job_id = jobs.add_job("os", "exam", "exam-2026-12-27", db_path=db_path)
    if status != "queued":
        jobs.set_status(job_id, status, db_path=db_path)

    client = TestClient(create_app(data_dir=data_dir))

    for url in (
        "/api/courses/os/lectures/2026-12-25-1",
        "/api/courses/os/materials/week1.pdf",
        "/api/courses/os/exams/exam",
        "/api/courses/os",
    ):
        res = client.delete(url)
        assert res.status_code == 409
        assert res.json()["detail"]

    assert not (data_dir / ".trash").exists()
    assert (data_dir / "os" / "audio" / "2026-12-25-1.m4a").is_file()
    assert (data_dir / "os" / "materials" / "week1.pdf").is_file()
    assert (data_dir / "os" / "exam.md").is_file()


def test_delete_missing_and_traversal_or_hidden_names_returns_404_or_405(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    (data_dir / ".trash").mkdir()
    (data_dir / ".trash" / "keep.txt").write_text("keep", encoding="utf-8")
    (data_dir / "os" / "audio" / ".DS_Store").write_bytes(b"")
    (data_dir / "os" / "materials" / ".hidden.pdf").write_bytes(b"%PDF")

    client = TestClient(create_app(data_dir=data_dir))

    for url in (
        "/api/courses/missing",
        "/api/courses/.trash",
        "/api/courses/%2e%2e",
        "/api/courses/os/lectures/missing",
        "/api/courses/os/lectures/%2e%2e",
        "/api/courses/os/lectures/.DS_Store",
        "/api/courses/os/materials/missing.pdf",
        "/api/courses/os/materials/%2e%2e",
        "/api/courses/os/materials/.hidden.pdf",
        "/api/courses/os/exams/missing",
        "/api/courses/os/exams/%2e%2e",
        "/api/courses/os/exams/.trash",
    ):
        res = client.delete(url)
        assert res.status_code in {404, 405}, f"{url} -> {res.status_code}"

    assert (data_dir / ".trash" / "keep.txt").read_text(encoding="utf-8") == "keep"
    assert list((data_dir / ".trash").iterdir()) == [data_dir / ".trash" / "keep.txt"]
    assert (data_dir / "os" / "audio" / ".DS_Store").is_file()
    assert (data_dir / "os" / "materials" / ".hidden.pdf").is_file()


def test_delete_all_courses_moves_all_to_same_trash_clears_jobs_and_keeps_term(
    tmp_path: Path,
) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    storage.ensure_course_dirs("ml", data_dir)
    db_path = data_dir / "jobs.db"

    (data_dir / "os" / "audio" / "2026-12-25-1.m4a").write_bytes(b"os-audio")
    (data_dir / "ml" / "notes" / "2026-12-25-1.md").write_text("# ML", encoding="utf-8")
    os_job = jobs.add_job("os", "lecture", "2026-12-25-1", db_path=db_path)
    jobs.set_status(os_job, "done", db_path=db_path)
    ml_job = jobs.add_job("ml", "exam", "exam", db_path=db_path)
    jobs.set_status(ml_job, "failed", error="err", db_path=db_path)

    timetable.save_timetable(
        data_dir,
        {
            "courses": [
                {
                    "course": "os",
                    "title": "운영체제",
                    "slots": [{"day": 0, "start": "09:00", "end": "10:30"}],
                },
                {
                    "course": "ml",
                    "title": "기계학습",
                    "slots": [{"day": 1, "start": "11:00", "end": "12:30"}],
                },
            ],
            "term": {"start": "2026-09-01", "end": "2026-12-20"},
        },
    )

    client = TestClient(create_app(data_dir=data_dir))

    res = client.delete("/api/courses")
    assert res.status_code == 204
    assert res.content == b""

    stamps = _trash_stamps(data_dir)
    assert len(stamps) == 1
    assert (stamps[0] / "os" / "audio" / "2026-12-25-1.m4a").read_bytes() == b"os-audio"
    assert (stamps[0] / "ml" / "notes" / "2026-12-25-1.md").read_text(encoding="utf-8") == "# ML"
    assert not (data_dir / "os").exists()
    assert not (data_dir / "ml").exists()
    assert jobs.list_jobs("os", db_path=db_path) == []
    assert jobs.list_jobs("ml", db_path=db_path) == []
    assert client.get("/api/timetable").json() == {
        "courses": [],
        "term": {"start": "2026-09-01", "end": "2026-12-20"},
    }
    assert client.get("/api/courses").json() == []


def test_delete_all_courses_returns_409_when_any_course_has_active_job(
    tmp_path: Path,
) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("ml", data_dir)
    storage.ensure_course_dirs("os", data_dir)
    db_path = data_dir / "jobs.db"

    (data_dir / "ml" / "audio" / "2026-12-25-1.m4a").write_bytes(b"ml")
    (data_dir / "os" / "audio" / "2026-12-25-1.m4a").write_bytes(b"os")
    ml_job = jobs.add_job("ml", "lecture", "2026-12-25-1", db_path=db_path)
    jobs.set_status(ml_job, "done", db_path=db_path)
    jobs.add_job("os", "lecture", "2026-12-25-1", db_path=db_path)

    expected_timetable = {
        "courses": [
            {
                "course": "ml",
                "title": "기계학습",
                "slots": [{"day": 1, "start": "11:00", "end": "12:30"}],
            },
            {
                "course": "os",
                "title": "운영체제",
                "slots": [{"day": 0, "start": "09:00", "end": "10:30"}],
            },
        ],
        "term": {"start": "2026-09-01", "end": "2026-12-20"},
    }
    timetable.save_timetable(data_dir, expected_timetable)

    client = TestClient(create_app(data_dir=data_dir))

    res = client.delete("/api/courses")
    assert res.status_code == 409
    assert res.json()["detail"]
    assert not (data_dir / ".trash").exists()
    assert (data_dir / "ml" / "audio" / "2026-12-25-1.m4a").read_bytes() == b"ml"
    assert (data_dir / "os" / "audio" / "2026-12-25-1.m4a").read_bytes() == b"os"
    assert client.get("/api/courses").json() == ["ml", "os"]
    assert client.get("/api/timetable").json() == expected_timetable
    assert len(jobs.list_jobs("ml", db_path=db_path)) == 1
    assert len(jobs.list_jobs("os", db_path=db_path)) == 1


def test_delete_all_courses_empty_and_without_timetable(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))

    empty_res = client.delete("/api/courses")
    assert empty_res.status_code == 204
    assert not (data_dir / ".trash").exists()
    assert not (data_dir / "timetable.json").exists()

    storage.ensure_course_dirs("os", data_dir)
    res = client.delete("/api/courses")
    assert res.status_code == 204
    assert not (data_dir / "timetable.json").exists()
    assert client.get("/api/courses").json() == []


def test_invalid_course_path_returns_404_for_note_exam_and_retry(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    client = TestClient(create_app(data_dir=data_dir))

    for method, url in (
        ("GET", "/api/courses/%2E%2E/lectures/x/note"),
        ("GET", "/api/courses/%2E%2E/exams/exam"),
        ("POST", "/api/courses/%2E%2E/lectures/x/retry"),
    ):
        res = client.request(method, url)
        assert res.status_code == 404
        assert res.json()["detail"] == "과목을 찾을 수 없습니다."


def test_delete_course_rejects_case_mismatch_and_keeps_folder(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("demo", data_dir)
    client = TestClient(create_app(data_dir=data_dir))

    res = client.delete("/api/courses/Demo")

    assert res.status_code == 404
    assert (data_dir / "demo").is_dir()
    assert client.get("/api/courses").json() == ["demo"]
    assert not (data_dir / ".trash").exists()


def test_blocks_cross_site_and_same_site_mutations(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    (data_dir / "os" / "notes" / "2026-12-25-1.md").write_text("# 노트", encoding="utf-8")
    client = TestClient(create_app(data_dir=data_dir))

    for fetch_site in ("cross-site", "same-site"):
        res = client.post(
            "/api/courses/os/exams",
            headers={"Sec-Fetch-Site": fetch_site},
        )
        assert res.status_code == 403
        assert res.json()["detail"]

    assert jobs.list_jobs("os", db_path=data_dir / "jobs.db") == []

    delete_res = client.delete(
        "/api/courses/os",
        headers={"Sec-Fetch-Site": "cross-site"},
    )
    assert delete_res.status_code == 403
    assert delete_res.json()["detail"]
    assert (data_dir / "os").is_dir()

    put_res = client.put(
        "/api/timetable",
        json={"courses": [], "term": None},
        headers={"Sec-Fetch-Site": "cross-site"},
    )
    assert put_res.status_code == 403
    assert put_res.json()["detail"]
    assert not (data_dir / "timetable.json").exists()


def test_allows_same_origin_none_missing_header_and_safe_methods(tmp_path: Path) -> None:
    data_dir = tmp_path / "data"
    storage.ensure_course_dirs("os", data_dir)
    (data_dir / "os" / "notes" / "2026-12-25-1.md").write_text("# 노트", encoding="utf-8")
    client = TestClient(create_app(data_dir=data_dir))
    today = date.today()

    same_origin = client.post(
        "/api/courses/os/exams",
        headers={"Sec-Fetch-Site": "same-origin"},
    )
    assert same_origin.status_code == 202
    assert same_origin.json() == {"name": "exam"}

    no_header = client.post("/api/courses/os/exams")
    assert no_header.status_code == 202
    assert no_header.json() == {"name": f"exam-{today}"}

    none_site = client.post(
        "/api/courses/os/exams",
        headers={"Sec-Fetch-Site": "none"},
    )
    assert none_site.status_code == 202
    assert none_site.json() == {"name": f"exam-{today}-2"}

    cross_site_get = client.get(
        "/api/courses/os/exams",
        headers={"Sec-Fetch-Site": "cross-site"},
    )
    assert cross_site_get.status_code == 200

    assert (
        client.head("/api/courses", headers={"Sec-Fetch-Site": "cross-site"}).status_code == 405
    )
    assert (
        client.options("/api/courses", headers={"Sec-Fetch-Site": "cross-site"}).status_code == 405
    )
