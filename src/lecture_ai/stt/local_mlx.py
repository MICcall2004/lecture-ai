"""맥 로컬 mlx-whisper STT 구현."""

from pathlib import Path

from lecture_ai.stt.cleanup import drop_repeats


def transcribe(audio_path: str | Path, glossary_path: str | Path | None = None) -> dict:
    """오디오 파일을 영어 텍스트로 전사하고 반복 세그먼트를 제거한다."""
    import mlx_whisper

    kwargs = {
        "path_or_hf_repo": "mlx-community/whisper-large-v3-turbo",
        "language": "en",
        "condition_on_previous_text": False,
        "compression_ratio_threshold": 2.4,
    }
    if glossary_path is not None:
        lines = Path(glossary_path).read_text(encoding="utf-8").splitlines()
        terms = [line.strip() for line in lines if line.strip() and not line.strip().startswith("#")]
        if terms:
            kwargs["initial_prompt"] = ", ".join(terms)

    result = mlx_whisper.transcribe(str(audio_path), **kwargs)
    return drop_repeats(result)
