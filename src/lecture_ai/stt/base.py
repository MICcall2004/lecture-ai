"""STT 인터페이스 약속. 구현체는 transcribe(audio_path) -> dict 를 제공한다. 반환: {"text": str, "segments": [{"start": float, "end": float, "text": str}, ...]}"""
