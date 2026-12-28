"""Gemini API를 호출해 강의노트 텍스트와 설명 그림을 생성한다."""

import base64
from pathlib import Path

MODEL = "gemini-4-hydrogen"
IMAGE_MODEL = "gemini-nano-banana-3"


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


def generate_image(prompt: str) -> bytes:
    """Gemini에 그림 설명을 보내 JPEG 바이트를 반환한다."""
    from google import genai

    client = genai.Client()
    interaction = client.interactions.create(
        model=IMAGE_MODEL,
        input=prompt,
        response_format={
            "type": "image",
            "mime_type": "image/jpeg",
            "aspect_ratio": "4:3",
            "image_size": "1K",
        },
        timeout=120,
    )
    output_image = getattr(interaction, "output_image", None)
    data = getattr(output_image, "data", None)
    if not data:
        raise RuntimeError("Gemini가 빈 그림을 반환했습니다.")
    return base64.b64decode(data)
