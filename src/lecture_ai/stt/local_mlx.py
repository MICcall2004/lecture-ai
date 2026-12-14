"""내 맥(Apple Silicon)용 로컬 Whisper 구현 (mlx-whisper)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from lecture_ai.stt.base import AudioPath
from lecture_ai.stt.cleanup import drop_repeats

try:
    import mlx_whisper
except ImportError:  # pragma: no cover
    mlx_whisper = None  # type: ignore[assignment]

DEFAULT_MODEL = "mlx-community/whisper-large-v3-turbo"
FIXED_LANGUAGE = "en"
DEFAULT_COMPRESSION_RATIO_THRESHOLD = 2.4


def load_glossary(glossary_path: AudioPath | None) -> str | None:
    """용어집 파일에서 주석(#)과 빈 줄을 제외하고 initial_prompt 문자열을 만든다."""
    if glossary_path is None:
        return None

    path = Path(glossary_path)
    terms: list[str] = []
    for raw_line in path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        terms.append(line)

    if not terms:
        return None
    return ", ".join(terms)


def _get_mlx_whisper() -> Any:
    if mlx_whisper is not None:
        return mlx_whisper
    try:
        import mlx_whisper as _mlx
    except ImportError as exc:
        raise ImportError(
            "mlx_whisper is required for local_mlx.transcribe. "
            "Install it with: pip install mlx-whisper"
        ) from exc
    return _mlx


def transcribe(
    audio_path: AudioPath,
    *,
    glossary_path: AudioPath | None = None,
    initial_prompt: str | None = None,
    model: str = DEFAULT_MODEL,
) -> dict[str, Any]:
    """mlx-whisper로 영어 오디오를 전사하고 drop_repeats로 환각을 제거한다."""
    prompt = initial_prompt if initial_prompt is not None else load_glossary(glossary_path)

    kwargs: dict[str, Any] = {
        "path_or_hf_repo": model,
        "language": FIXED_LANGUAGE,
        "condition_on_previous_text": False,
        "compression_ratio_threshold": DEFAULT_COMPRESSION_RATIO_THRESHOLD,
    }
    if prompt:
        kwargs["initial_prompt"] = prompt

    backend = _get_mlx_whisper()
    raw_result = backend.transcribe(str(audio_path), **kwargs)
    return drop_repeats(raw_result)
