"""화면 확인용 임시 데이터 API 서버."""

from datetime import date, timedelta
from pathlib import Path
import tempfile

from lecture_ai import api, storage

DEMO_NOTE = """# verify 노트

> **시험 핵심 포인트**
> 페이지 테이블은 가상 주소를 물리 주소로 바꾼다.

| 구분 | 설명 |
| --- | --- |
| 가상 주소 | 프로그램이 보는 주소 |
| 물리 주소 | 실제 메모리 주소 |

```text
VPN -> Page Table -> PFN
```
"""

DEMO_EXAM = """# 시험공부

## 핵심 개념 요약

가상 메모리는 주소를 페이지 단위로 나누어 관리한다.

## 용어 정리표

| 용어 | 영어 원문 | 설명 |
| --- | --- | --- |
| **페이지** | Page | 가상 메모리를 나누는 고정 크기 블록 |

## 예상 문제와 답

### 문제 1.
가상 주소를 물리 주소로 바꾸는 표는 무엇인가?

**모범 답안**: 페이지 테이블(Page Table)이다.
"""


def seed(data_dir: Path) -> None:
    """확인용 verify-demo 과목과 강의 2개, 시험자료 1개를 만든다."""
    dirs = storage.ensure_course_dirs("verify-demo", data_dir)
    today = date.today()
    yesterday = today - timedelta(days=1)
    (dirs["audio"] / f"{today}-1.m4a").write_bytes(b"")
    (dirs["notes"] / f"{today}-1.md").write_text(DEMO_NOTE, encoding="utf-8")
    (dirs["audio"] / f"{yesterday}-1.m4a").write_bytes(b"")
    (storage.course_dir("verify-demo", data_dir) / "exam.md").write_text(
        DEMO_EXAM, encoding="utf-8"
    )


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
