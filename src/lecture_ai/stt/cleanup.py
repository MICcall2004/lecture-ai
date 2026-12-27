"""STT 결과에서 연속 반복과 끝부분 환각을 제거한다."""

import re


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
    """연속 반복 문장과 세그먼트, 마지막 "you" 환각을 제거한 새 결과 dict를 반환한다."""
    kept = []
    prev = None
    for seg in result.get("segments", []):
        text = _collapse_sentences(seg["text"])
        key = text.strip().lower()
        if key == prev:
            continue
        prev = key
        kept.append({**seg, "text": text})
    if kept and re.sub(r"\W", "", kept[-1]["text"]).lower() == "you":
        kept.pop()
    return {
        **result,
        "segments": kept,
        "text": " ".join(seg["text"].strip() for seg in kept),
    }
