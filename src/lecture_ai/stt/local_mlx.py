"""맥 로컬 mlx-whisper STT 구현."""

from pathlib import Path

from lecture_ai.stt.cleanup import drop_repeats


def transcribe(audio_path: str | Path) -> dict:
    """오디오 파일을 영어 텍스트로 전사하고 반복 세그먼트를 제거한다."""
    import mlx_whisper

    result = mlx_whisper.transcribe(
        str(audio_path),
        path_or_hf_repo="mlx-community/whisper-large-v3-turbo",
        language="en",
        condition_on_previous_text=False,
        compression_ratio_threshold=2.4,
    )
    return drop_repeats(result)
