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

    response = client.get("/api/courses/verify-demo/lectures")

    assert response.status_code == 200
    items = [
        (item["id"], item["status"], item["title"], item["error"])
        for item in response.json()
    ]
    assert items == [
        ("2026-12-21-1", "failed", None, "처리 기록 없음"),
        ("2026-12-20-1", "done", "verify 노트", None),
    ]
