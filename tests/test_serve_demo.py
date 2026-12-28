from datetime import date, timedelta
from pathlib import Path
import runpy

from fastapi.testclient import TestClient

from lecture_ai.api import create_app

SERVE_DEMO_PATH = Path(__file__).resolve().parents[1] / ".claude/skills/verify/serve_demo.py"
seed = runpy.run_path(str(SERVE_DEMO_PATH))["seed"]


def test_seed_creates_verify_demo_course(tmp_path: Path) -> None:
    seed(tmp_path)
    client = TestClient(create_app(data_dir=tmp_path))

    response = client.get("/api/courses")

    assert response.status_code == 200
    assert response.json() == ["verify-demo"]


def test_seed_creates_two_demo_lectures(tmp_path: Path) -> None:
    seed(tmp_path)
    client = TestClient(create_app(data_dir=tmp_path))
    today = date.today()
    yesterday = today - timedelta(days=1)

    response = client.get("/api/courses/verify-demo/lectures")

    assert response.status_code == 200
    items = [
        (item["id"], item["status"], item["title"], item["error"])
        for item in response.json()
    ]
    assert items == [
        (f"{today}-1", "done", "verify 노트", None),
        (f"{yesterday}-1", "failed", None, "처리 기록 없음"),
    ]


def test_seed_creates_demo_note_and_exam(tmp_path: Path) -> None:
    seed(tmp_path)
    client = TestClient(create_app(data_dir=tmp_path))
    today = date.today()

    note_res = client.get(f"/api/courses/verify-demo/lectures/{today}-1/note")
    assert note_res.status_code == 200
    note = note_res.json()
    assert note["title"] == "verify 노트"
    assert note["markdown"].startswith("# verify 노트\n")
    assert "> **시험 핵심 포인트**" in note["markdown"]
    assert "| --- |" in note["markdown"]
    assert "```" in note["markdown"]

    exams_res = client.get("/api/courses/verify-demo/exams")
    assert exams_res.status_code == 200
    assert exams_res.json() == [{"name": "exam", "status": "done", "error": None}]

    exam_res = client.get("/api/courses/verify-demo/exams/exam")
    assert exam_res.status_code == 200
    markdown = exam_res.json()["markdown"]
    assert "## 핵심 개념 요약" in markdown
    assert "## 용어 정리표" in markdown
    assert "## 예상 문제와 답" in markdown
    assert "### 문제 1." in markdown
    assert "**모범 답안**" in markdown
