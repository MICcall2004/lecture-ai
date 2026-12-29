"""Gemini API를 호출해 강의노트 텍스트와 설명 그림을 생성한다."""

import base64
from pathlib import Path

MODEL = "gemini-4-hydrogen"
IMAGE_MODEL = "gemini-nano-banana-3"
TEXT_TIMEOUT_MS = 600_000
MIME_TYPES = {
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
}


def _mime_type(path: Path) -> str:
    mime = MIME_TYPES.get(path.suffix.lower())
    if mime is None:
        raise ValueError(f"지원하지 않는 파일 형식입니다: {path.suffix}")
    return mime


def _generate(prompt: str, documents: list[Path], config: dict | None = None) -> str:
    from google import genai

    client = genai.Client(http_options={"timeout": TEXT_TIMEOUT_MS})
    contents: list[object] = []
    for doc in documents:
        mime = _mime_type(doc)
        if mime == "application/pdf":
            contents.append(f"다음 강의자료 PDF 파일명: {doc.name}")
        contents.append(
            genai.types.Part.from_bytes(data=doc.read_bytes(), mime_type=mime)
        )
    contents.append(prompt)
    kwargs = {"config": config} if config is not None else {}
    response = client.models.generate_content(model=MODEL, contents=contents, **kwargs)
    if not response.text:
        raise RuntimeError("Gemini가 빈 응답을 반환했습니다.")
    return response.text


def generate(prompt: str, documents: list[Path]) -> str:
    """Gemini에 지시문과 PDF 문서를 보내 응답 텍스트를 반환한다."""
    return _generate(prompt, documents)


def generate_json(prompt: str, documents: list[Path], schema: dict) -> str:
    """Gemini에 지시문·문서·JSON 스키마를 보내 JSON 문자열을 반환한다."""
    return _generate(
        prompt,
        documents,
        config={"response_mime_type": "application/json", "response_json_schema": schema},
    )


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
