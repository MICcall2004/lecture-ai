"""exam/pack.py 테스트."""

import json
import random
from pathlib import Path

from fastapi.testclient import TestClient
import pytest

from lecture_ai.api import create_app
from lecture_ai.exam import pack
from lecture_ai.notes import llm


@pytest.fixture(autouse=True)
def _stub_generate_json(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(llm, "generate_json", lambda prompt, documents, schema: "[]")


def _write_note(data_dir: Path, course: str, name: str, content: str) -> None:
    notes_dir = data_dir / course / "notes"
    notes_dir.mkdir(parents=True, exist_ok=True)
    (notes_dir / f"{name}.md").write_text(content, encoding="utf-8")


def test_make_exam_pack_saves_markdown_and_returns_path(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "첫 번째 강의노트")
    monkeypatch.setattr(llm, "generate", lambda prompt, documents: "# 시험공부\n요약")

    output_path = pack.make_exam_pack("eng", data_dir=data_dir, name="exam-2026-12-28")

    expected_path = data_dir / "eng" / "exam-2026-12-28.md"
    assert output_path == expected_path
    assert expected_path.exists()
    assert expected_path.read_text(encoding="utf-8") == "# 시험공부\n요약"


def test_make_exam_pack_builds_prompt_with_template_and_sorted_notes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "b", "노트 B 내용")
    _write_note(data_dir, "eng", "a", "노트 A 내용")
    captured: dict[str, object] = {}

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        captured["prompt"] = prompt
        return "exam"

    monkeypatch.setattr(llm, "generate", fake_generate)

    pack.make_exam_pack("eng", data_dir=data_dir)

    prompt = captured["prompt"]
    assert isinstance(prompt, str)
    template = pack.PROMPT_PATH.read_text(encoding="utf-8")
    assert prompt.startswith(template)
    header_a = "\n\n## 강의노트: a\n노트 A 내용"
    header_b = "\n\n## 강의노트: b\n노트 B 내용"
    assert header_a in prompt
    assert header_b in prompt
    assert prompt.index(header_a) < prompt.index(header_b)


def test_make_exam_pack_passes_sorted_pdfs_or_empty_when_no_materials(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "노트 A")
    received: list[list[Path]] = []

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        received.append(documents)
        return "exam"

    monkeypatch.setattr(llm, "generate", fake_generate)

    pack.make_exam_pack("eng", data_dir=data_dir)
    assert received[-1] == []

    (data_dir / "eng" / "exam.md").unlink()
    materials_dir = data_dir / "eng" / "materials"
    materials_dir.mkdir(parents=True)
    b_pdf = materials_dir / "b.pdf"
    a_pdf = materials_dir / "a.pdf"
    b_pdf.write_bytes(b"%PDF-b")
    a_pdf.write_bytes(b"%PDF-a")

    pack.make_exam_pack("eng", data_dir=data_dir)
    assert received[-1] == [a_pdf, b_pdf]


def test_make_exam_pack_passes_uppercase_pdf_to_exam_and_quiz(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "노트 A")
    materials_dir = data_dir / "eng" / "materials"
    materials_dir.mkdir(parents=True)
    slides_pdf = materials_dir / "Slides.PDF"
    slides_pdf.write_bytes(b"%PDF-slides")
    exam_docs: list[list[Path]] = []
    quiz_docs: list[list[Path]] = []

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        exam_docs.append(documents)
        return "exam"

    def fake_generate_json(
        prompt: str, documents: list[Path], schema: dict[str, object]
    ) -> str:
        quiz_docs.append(documents)
        return "[]"

    monkeypatch.setattr(llm, "generate", fake_generate)
    monkeypatch.setattr(llm, "generate_json", fake_generate_json)

    pack.make_exam_pack("eng", data_dir=data_dir)

    assert exam_docs == [[slides_pdf]]
    assert quiz_docs == [[slides_pdf]]


def test_make_exam_pack_raises_when_no_notes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    called = False

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        nonlocal called
        called = True
        return "exam"

    monkeypatch.setattr(llm, "generate", fake_generate)

    with pytest.raises(FileNotFoundError):
        pack.make_exam_pack("eng", data_dir=data_dir)

    assert not called


def test_make_exam_pack_raises_when_output_exists(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "노트 A")
    existing_file = data_dir / "eng" / "exam.md"
    existing_file.write_text("existing exam", encoding="utf-8")

    called = False

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        nonlocal called
        called = True
        return "new exam"

    monkeypatch.setattr(llm, "generate", fake_generate)

    with pytest.raises(FileExistsError):
        pack.make_exam_pack("eng", data_dir=data_dir)

    assert existing_file.read_text(encoding="utf-8") == "existing exam"
    assert not called


def test_make_exam_pack_generates_two_images_and_replaces_tags(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "강의노트")
    raw_exam = (
        "## 핵심 개념 요약\n\n"
        "### 1. 상태 전이\n"
        "- 설명\n\n"
        "[[그림: 프로세스 상태 전이 | Five boxes connected by arrows]]\n\n"
        "### 2. 파이프라인\n"
        "- 설명\n\n"
        "[[그림: 명령어 파이프라인 | Four stages IF ID EX WB]]\n"
    )
    prompts: list[str] = []

    def fake_generate_image(prompt: str) -> bytes:
        prompts.append(prompt)
        return f"jpeg-{len(prompts)}".encode()

    monkeypatch.setattr(llm, "generate", lambda prompt, documents: raw_exam)
    monkeypatch.setattr(llm, "generate_image", fake_generate_image)

    output_path = pack.make_exam_pack("eng", data_dir=data_dir, name="exam")

    image_dir = data_dir / "eng" / "exam_images" / "exam"
    assert (image_dir / "1.jpg").read_bytes() == b"jpeg-1"
    assert (image_dir / "2.jpg").read_bytes() == b"jpeg-2"
    content = output_path.read_text(encoding="utf-8")
    assert (
        "\n\n![프로세스 상태 전이](exam_images/exam/1.jpg)\n\n"
        "프로세스 상태 전이 (AI 생성 그림)\n\n"
    ) in content
    assert (
        "\n\n![명령어 파이프라인](exam_images/exam/2.jpg)\n\n"
        "명령어 파이프라인 (AI 생성 그림)\n"
    ) in content
    assert "[[그림" not in content
    image_prefix = pack.IMAGE_PROMPT_PATH.read_text(encoding="utf-8").strip()
    assert prompts == [
        f"{image_prefix}\nFive boxes connected by arrows",
        f"{image_prefix}\nFour stages IF ID EX WB",
    ]


def test_make_exam_pack_continues_when_first_image_fails(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "강의노트")
    raw_exam = (
        "### 1. 첫 주제\n"
        "- 앞 본문\n\n"
        "[[그림: 실패 그림 | Broken diagram]]\n\n"
        "### 2. 둘째 주제\n"
        "- 뒤 본문\n\n"
        "[[그림: 성공 그림 | Working diagram]]\n"
    )
    calls = 0

    def fake_generate_image(prompt: str) -> bytes:
        nonlocal calls
        calls += 1
        if calls == 1:
            raise RuntimeError("image error")
        return b"jpeg-2"

    monkeypatch.setattr(llm, "generate", lambda prompt, documents: raw_exam)
    monkeypatch.setattr(llm, "generate_image", fake_generate_image)

    output_path = pack.make_exam_pack("eng", data_dir=data_dir)

    assert output_path.exists()
    content = output_path.read_text(encoding="utf-8")
    assert "앞 본문" in content
    assert "뒤 본문" in content
    assert "실패 그림" not in content
    assert "[[그림" not in content
    assert (
        "![성공 그림](exam_images/exam/2.jpg)\n\n"
        "성공 그림 (AI 생성 그림)"
    ) in content
    image_dir = data_dir / "eng" / "exam_images" / "exam"
    assert not (image_dir / "1.jpg").exists()
    assert (image_dir / "2.jpg").read_bytes() == b"jpeg-2"
    stderr_lines = capsys.readouterr().err.strip().splitlines()
    assert len(stderr_lines) == 1


def test_add_images_caps_at_max_images_and_strips_fourth_tag(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    raw_exam = (
        "[[그림: 첫 그림 | First]]\n\n"
        "[[그림: 둘째 그림 | Second]]\n\n"
        "[[그림: 셋째 그림 | Third]]\n\n"
        "[[그림: 넷째 그림 | Fourth]]\n"
        "본문 [[그림: 남은 표시]] 끝\n"
    )
    calls = 0

    def fake_generate_image(prompt: str) -> bytes:
        nonlocal calls
        calls += 1
        return f"jpeg-{calls}".encode()

    monkeypatch.setattr(llm, "generate_image", fake_generate_image)

    image_dir = tmp_path / "exam"
    result = pack.add_images(raw_exam, image_dir)

    assert calls == 3
    assert (image_dir / "1.jpg").read_bytes() == b"jpeg-1"
    assert (image_dir / "2.jpg").read_bytes() == b"jpeg-2"
    assert (image_dir / "3.jpg").read_bytes() == b"jpeg-3"
    assert not (image_dir / "4.jpg").exists()
    assert "넷째 그림" not in result
    assert "남은 표시" not in result
    assert "[[그림" not in result
    assert "![첫 그림](exam_images/exam/1.jpg)" in result
    assert "![둘째 그림](exam_images/exam/2.jpg)" in result
    assert "![셋째 그림](exam_images/exam/3.jpg)" in result


def test_add_images_does_not_strip_next_line_after_unclosed_tag(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    raw_exam = (
        "닫히지 않은 [[그림: 미완성 표시\n"
        "다음 줄 코드: m[a[0]]\n"
    )
    monkeypatch.setattr(llm, "generate_image", lambda prompt: b"jpeg")

    result = pack.add_images(raw_exam, tmp_path / "exam")

    assert "다음 줄 코드: m[a[0]]" in result


def test_make_exam_pack_saves_shuffled_quiz_and_api_returns_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "가상 메모리(virtual memory) 설명")
    steps: list[str] = []
    source_quiz = [
        {
            "question": "페이지 폴트(page fault)가 발생하는 시점은?",
            "options": ["할당된 프레임 접근", "디스크에 있는 페이지 접근", "캐시 히트", "레지스터 읽기"],
            "answer": 1,
            "explanation": "메모리에 없는 페이지에 접근하면 페이지 폴트가 발생한다.",
        }
    ]

    def fake_generate(prompt: str, documents: list[Path]) -> str:
        steps.append("text")
        return "[[그림: 페이징 | Paging diagram]]\n본문"

    def fake_generate_image(prompt: str) -> bytes:
        steps.append("image")
        return b"jpeg"

    def fake_generate_json(
        prompt: str, documents: list[Path], schema: dict[str, object]
    ) -> str:
        assert not (data_dir / "eng" / "exam.md").exists()
        steps.append("quiz")
        return json.dumps(source_quiz, ensure_ascii=False)

    monkeypatch.setattr(llm, "generate", fake_generate)
    monkeypatch.setattr(llm, "generate_image", fake_generate_image)
    monkeypatch.setattr(llm, "generate_json", fake_generate_json)
    monkeypatch.setattr(random, "shuffle", lambda seq: seq.reverse())

    output_path = pack.make_exam_pack("eng", data_dir=data_dir, name="exam")

    assert steps == ["text", "image", "quiz"]
    assert output_path.exists()
    quiz_path = data_dir / "eng" / "exam_quizzes" / "exam.json"
    assert quiz_path.is_file()

    client = TestClient(create_app(data_dir=data_dir))
    response = client.get("/api/courses/eng/exams/exam")
    assert response.status_code == 200
    body = response.json()
    assert len(body["quiz"]) == 1
    returned = body["quiz"][0]
    assert returned["options"] == list(reversed(source_quiz[0]["options"]))
    assert returned["options"][returned["answer"]] == "디스크에 있는 페이지 접근"


def test_make_exam_pack_succeeds_and_api_returns_null_quiz_when_quiz_fails(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
):
    data_dir = tmp_path / "data"
    _write_note(data_dir, "eng", "a", "강의노트")
    monkeypatch.setattr(llm, "generate", lambda prompt, documents: "# 시험공부\n본문")

    def fail_quiz(
        prompt: str, documents: list[Path], schema: dict[str, object]
    ) -> str:
        raise RuntimeError("quiz failed")

    monkeypatch.setattr(llm, "generate_json", fail_quiz)

    output_path = pack.make_exam_pack("eng", data_dir=data_dir, name="exam")

    assert output_path.exists()
    assert not (data_dir / "eng" / "exam_quizzes" / "exam.json").exists()
    assert len(capsys.readouterr().err.strip().splitlines()) == 1

    client = TestClient(create_app(data_dir=data_dir))
    response = client.get("/api/courses/eng/exams/exam")
    assert response.status_code == 200
    assert response.json() == {"name": "exam", "markdown": "# 시험공부\n본문", "quiz": None}
