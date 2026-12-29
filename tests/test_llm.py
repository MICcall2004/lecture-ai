"""notes/llm.py 테스트."""

import base64
import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from lecture_ai.notes import llm


def _patch_genai(
    monkeypatch: pytest.MonkeyPatch,
    response_text: str | None,
    captured: dict[str, object] | None = None,
    error: Exception | None = None,
) -> None:
    def generate_content(
        *, model: str, contents: list[object], config: dict[str, object] | None = None
    ) -> SimpleNamespace:
        if captured is not None:
            captured["model"] = model
            captured["contents"] = contents
            if config is not None:
                captured["config"] = config
        if error is not None:
            raise error
        return SimpleNamespace(text=response_text)

    class FakeClient:
        def __init__(self, *, http_options: dict[str, object] | None = None) -> None:
            if captured is not None:
                captured["http_options"] = http_options
            self.models = SimpleNamespace(generate_content=generate_content)

    class FakePart:
        @staticmethod
        def from_bytes(*, data: bytes, mime_type: str) -> tuple[str, bytes, str]:
            return ("part", data, mime_type)

    fake_genai = SimpleNamespace(
        Client=FakeClient,
        types=SimpleNamespace(Part=FakePart),
    )
    monkeypatch.setitem(sys.modules, "google", SimpleNamespace(genai=fake_genai))
    monkeypatch.setitem(sys.modules, "google.genai", fake_genai)


def test_generate_returns_response_text(monkeypatch: pytest.MonkeyPatch) -> None:
    _patch_genai(monkeypatch, "# 강의노트\n내용")

    result = llm.generate("정리해줘", [])

    assert result == "# 강의노트\n내용"


@pytest.mark.parametrize("response_text", [None, ""])
def test_generate_raises_when_response_text_is_missing(
    monkeypatch: pytest.MonkeyPatch, response_text: str | None
) -> None:
    _patch_genai(monkeypatch, response_text)

    with pytest.raises(RuntimeError):
        llm.generate("정리해줘", [])


def test_generate_builds_contents_with_pdf_parts_before_prompt(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    first_pdf = tmp_path / "a.pdf"
    second_pdf = tmp_path / "b.pdf"
    first_pdf.write_bytes(b"%PDF-1")
    second_pdf.write_bytes(b"%PDF-2")
    captured: dict[str, object] = {}
    _patch_genai(monkeypatch, "노트", captured=captured)

    llm.generate("프롬프트", [first_pdf, second_pdf])

    assert captured["model"] == llm.MODEL
    assert captured["contents"] == [
        "다음 강의자료 PDF 파일명: a.pdf",
        ("part", b"%PDF-1", "application/pdf"),
        "다음 강의자료 PDF 파일명: b.pdf",
        ("part", b"%PDF-2", "application/pdf"),
        "프롬프트",
    ]


def test_generate_json_passes_mime_type_schema_and_pdf_parts(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    pdf_path = tmp_path / "slides.pdf"
    pdf_path.write_bytes(b"%PDF-slides")
    schema = {"type": "array", "items": {"type": "string"}}
    captured: dict[str, object] = {}
    _patch_genai(monkeypatch, '["ok"]', captured=captured)

    result = llm.generate_json("문제 생성", [pdf_path], schema)

    assert result == '["ok"]'
    assert captured["model"] == llm.MODEL
    assert captured["contents"] == [
        "다음 강의자료 PDF 파일명: slides.pdf",
        ("part", b"%PDF-slides", "application/pdf"),
        "문제 생성",
    ]
    assert captured["config"] == {
        "response_mime_type": "application/json",
        "response_json_schema": schema,
    }


@pytest.mark.parametrize(
    ("filename", "expected_mime"),
    [
        ("schedule.png", "image/png"),
        ("schedule.jpg", "image/jpeg"),
        ("schedule.jpeg", "image/jpeg"),
    ],
)
def test_generate_json_sends_image_part_without_pdf_label(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    filename: str,
    expected_mime: str,
) -> None:
    image_path = tmp_path / filename
    image_path.write_bytes(b"img-bytes")
    schema = {"type": "array"}
    captured: dict[str, object] = {}
    _patch_genai(monkeypatch, "[]", captured=captured)

    result = llm.generate_json("시간표 추출", [image_path], schema)

    assert result == "[]"
    assert captured["model"] == llm.MODEL
    assert captured["contents"] == [
        ("part", b"img-bytes", expected_mime),
        "시간표 추출",
    ]
    assert captured["config"] == {
        "response_mime_type": "application/json",
        "response_json_schema": schema,
    }


@pytest.mark.parametrize("response_text", [None, ""])
def test_generate_json_raises_when_response_text_is_missing(
    monkeypatch: pytest.MonkeyPatch, response_text: str | None
) -> None:
    _patch_genai(monkeypatch, response_text)

    with pytest.raises(RuntimeError):
        llm.generate_json("문제 생성", [], {"type": "array"})


def test_generate_sets_client_timeout(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: dict[str, object] = {}
    _patch_genai(monkeypatch, "노트", captured=captured)

    llm.generate("정리해줘", [])

    assert captured["http_options"] == {"timeout": 600_000}


def test_generate_json_sets_client_timeout(monkeypatch: pytest.MonkeyPatch) -> None:
    captured: dict[str, object] = {}
    _patch_genai(monkeypatch, "[]", captured=captured)

    llm.generate_json("문제 생성", [], {"type": "array"})

    assert captured["http_options"] == {"timeout": 600_000}


def test_generate_propagates_timeout_error(monkeypatch: pytest.MonkeyPatch) -> None:
    timeout_error = TimeoutError("timed out")
    _patch_genai(monkeypatch, None, error=timeout_error)

    with pytest.raises(TimeoutError) as exc_info:
        llm.generate("정리해줘", [])

    assert exc_info.value is timeout_error


def _patch_genai_image(
    monkeypatch: pytest.MonkeyPatch,
    interaction: SimpleNamespace,
    captured: dict[str, object] | None = None,
) -> None:
    def create(
        *,
        model: str,
        input: str,
        response_format: dict[str, str],
        timeout: int,
    ) -> SimpleNamespace:
        if captured is not None:
            captured["model"] = model
            captured["input"] = input
            captured["response_format"] = response_format
            captured["timeout"] = timeout
        return interaction

    class FakeClient:
        def __init__(self) -> None:
            self.interactions = SimpleNamespace(create=create)

    fake_genai = SimpleNamespace(Client=FakeClient)
    monkeypatch.setitem(sys.modules, "google", SimpleNamespace(genai=fake_genai))
    monkeypatch.setitem(sys.modules, "google.genai", fake_genai)


def test_generate_image_decodes_base64_and_passes_request_options(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    encoded = base64.b64encode(b"fake-jpeg").decode("ascii")
    captured: dict[str, object] = {}
    _patch_genai_image(
        monkeypatch,
        SimpleNamespace(output_image=SimpleNamespace(data=encoded)),
        captured=captured,
    )

    result = llm.generate_image("draw diagram")

    assert result == b"fake-jpeg"
    assert captured["model"] == llm.IMAGE_MODEL
    assert captured["input"] == "draw diagram"
    assert captured["timeout"] == 120
    assert captured["response_format"] == {
        "type": "image",
        "mime_type": "image/jpeg",
        "aspect_ratio": "4:3",
        "image_size": "1K",
    }


@pytest.mark.parametrize(
    "interaction",
    [
        SimpleNamespace(),
        SimpleNamespace(output_image=None),
        SimpleNamespace(output_image=SimpleNamespace(data=None)),
        SimpleNamespace(output_image=SimpleNamespace(data="")),
    ],
)
def test_generate_image_raises_when_output_image_is_missing(
    monkeypatch: pytest.MonkeyPatch, interaction: SimpleNamespace
) -> None:
    _patch_genai_image(monkeypatch, interaction)

    with pytest.raises(RuntimeError):
        llm.generate_image("draw diagram")
