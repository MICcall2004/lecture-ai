"""화면 확인용 임시 데이터 API 서버."""

from pathlib import Path
import tempfile

from lecture_ai import api, storage


def seed(data_dir: Path) -> None:
    """확인용 verify-demo 과목과 강의 2개를 만든다."""
    dirs = storage.ensure_course_dirs("verify-demo", data_dir)
    (dirs["audio"] / "2026-12-20-1.m4a").write_bytes(b"")
    (dirs["notes"] / "2026-12-20-1.md").write_text("# verify 노트\n", encoding="utf-8")
    (dirs["audio"] / "2026-12-21-1.m4a").write_bytes(b"")


def main() -> None:
    """임시 폴더에 가짜 데이터를 만들고 127.0.0.1:8000에서 API 서버를 켠다."""
    import uvicorn

    with tempfile.TemporaryDirectory() as tmp:
        data_dir = Path(tmp)
        seed(data_dir)
        print(data_dir, flush=True)
        uvicorn.run(api.create_app(data_dir), host="127.0.0.1", port=8000)


if __name__ == "__main__":
    main()
