"""STT 인터페이스: transcribe(audio_path) -> dict. 구현체는 이 인터페이스를 따른다."""

from __future__ import annotations

from pathlib import Path
from typing import Any, Protocol, TypedDict, runtime_checkable

AudioPath = str | Path


class TranscriptSegment(TypedDict, total=False):
    """Whisper 세그먼트 단위 결과."""

    id: int
    start: float
    end: float
    text: str


class TranscriptResult(TypedDict, total=False):
    """STT 결과 딕셔너리 스키마."""

    text: str
    segments: list[TranscriptSegment]
    language: str


@runtime_checkable
class Transcriber(Protocol):
    """모든 STT 구현체(로컬 mlx-whisper, 외부 API 등)가 따르는 프로토콜."""

    def transcribe(
        self,
        audio_path: AudioPath,
        *,
        glossary_path: AudioPath | None = None,
    ) -> dict[str, Any]:
        """오디오 파일을 텍스트로 변환하고 결과 dict를 반환한다."""
        ...


def transcribe(
    audio_path: AudioPath,
    *,
    glossary_path: AudioPath | None = None,
) -> dict[str, Any]:
    """STT 진입점 인터페이스. 구체 구현체(예: local_mlx.transcribe)를 사용해야 한다."""
    raise NotImplementedError(
        "STT backend is not configured. Use a concrete implementation "
        "such as lecture_ai.stt.local_mlx.transcribe."
    )
