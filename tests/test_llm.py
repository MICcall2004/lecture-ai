"""notes/llm.py 테스트."""

import sys
from pathlib import Path
from types import SimpleNamespace

import pytest

from lecture_ai.notes import llm


def _patch_genai(
    monkeypatch: pytest.MonkeyPatch,
    response_text: str | None,
    captured: dict[str, object] | None = None,
) -> None:
    def generate_content(*, model: str, contents: list[object]) -> SimpleNamespace:
        if captured is not None:
            captured["model"] = model
            captured["contents"] = contents
        return SimpleNamespace(text=response_text)

    class FakeClient:
        def __init__(self) -> None:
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


def test_generate_raises_when_response_text_is_none(monkeypatch: pytest.MonkeyPatch) -> None:
    _patch_genai(monkeypatch, None)

    with pytest.raises(RuntimeError):
        llm.generate("정리해줘", [])


def test_generate_raises_when_response_text_is_empty(monkeypatch: pytest.MonkeyPatch) -> None:
    _patch_genai(monkeypatch, "")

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
        ("part", b"%PDF-1", "application/pdf"),
        ("part", b"%PDF-2", "application/pdf"),
        "프롬프트",
    ]
