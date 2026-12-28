"""Gemini API를 호출해 강의노트 텍스트를 생성한다."""

from pathlib import Path

MODEL = "gemini-4-hydrogen"


def generate(prompt: str, documents: list[Path]) -> str:
    """Gemini에 지시문과 PDF 문서를 보내 응답 텍스트를 반환한다."""
    from google import genai

    client = genai.Client()
    contents: list[object] = []
    for doc in documents:
        contents.append(f"다음 강의자료 PDF 파일명: {doc.name}")
        contents.append(
            genai.types.Part.from_bytes(
                data=doc.read_bytes(), mime_type="application/pdf"
            )
        )
    contents.append(prompt)
    response = client.models.generate_content(model=MODEL, contents=contents)
    if not response.text:
        raise RuntimeError("Gemini가 빈 응답을 반환했습니다.")
    return response.text
