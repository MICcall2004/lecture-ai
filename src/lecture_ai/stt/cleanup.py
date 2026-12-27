"""STT 결과에서 연속 반복과 끝부분 환각을 제거한다."""

import re

TRAILING_GAP_SECONDS = 10


def _collapse_sentences(text: str) -> str:
    """연속으로 반복되는 문장을 하나만 남긴다."""
    kept = []
    prev = None
    for sentence in re.split(r"(?<=[.?!])\s+", text):
        key = sentence.strip().lower()
        if key == prev:
            continue
        prev = key
        kept.append(sentence)
    return " ".join(kept)


def drop_repeats(result: dict) -> dict:
    """연속 반복 문장과 세그먼트, 긴 공백 뒤의 짧은 끝 환각을 제거한 새 결과 dict를 반환한다."""
    kept = []
    prev = None
    prev_end = float("inf")
    gap = 0
    for seg in result.get("segments", []):
        seg_gap = seg["start"] - prev_end
        prev_end = seg["end"]
        text = _collapse_sentences(seg["text"])
        key = text.strip().lower()
        if key == prev:
            continue
        prev = key
        gap = seg_gap
        kept.append({**seg, "text": text})
    if gap >= TRAILING_GAP_SECONDS and len(kept[-1]["text"].split()) <= 3:
        kept.pop()
    return {
        **result,
        "segments": kept,
        "text": " ".join(seg["text"].strip() for seg in kept),
    }
