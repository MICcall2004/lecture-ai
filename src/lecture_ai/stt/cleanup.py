"""STT 결과에서 연속 반복 세그먼트를 제거한다."""


def drop_repeats(result: dict) -> dict:
    """연속으로 반복되는 세그먼트를 제거한 새 결과 dict를 반환한다."""
    kept = []
    prev = None
    for seg in result.get("segments", []):
        key = seg["text"].strip().lower()
        if key == prev:
            continue
        prev = key
        kept.append(dict(seg))
    return {
        **result,
        "segments": kept,
        "text": " ".join(seg["text"].strip() for seg in kept),
    }
