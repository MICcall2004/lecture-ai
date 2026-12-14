"""STT 결과 후처리: 환각(반복 문장) 제거 등. Whisper 없이 테스트 가능한 순수 함수만 둔다."""

from __future__ import annotations

import re
from typing import Any, overload

_SENTENCE_SPLIT_RE = re.compile(r"(?<=[.!?])\s+")
_WHITESPACE_RE = re.compile(r"\s+")


def _normalize(text: str) -> str:
    """비교용 정규화: 앞뒤 공백 제거, 연속 공백 단일화, 소문자화."""
    return _WHITESPACE_RE.sub(" ", text.strip()).lower()


def _drop_consecutive_items(items: list[str], max_repeats: int) -> list[str]:
    """정규화 기준 연속 중복 항목을 최대 max_repeats개까지만 남긴다."""
    kept: list[str] = []
    prev_key: str | None = None
    repeat_count = 0

    for item in items:
        key = _normalize(item)
        if not key:
            continue
        if key == prev_key:
            repeat_count += 1
            if repeat_count <= max_repeats:
                kept.append(item)
        else:
            prev_key = key
            repeat_count = 1
            kept.append(item)
    return kept


def _drop_repeats_text(text: str, max_repeats: int) -> str:
    """문자열 내부의 연속 반복 줄 및 연속 반복 문장을 제거한다."""
    if not text or not text.strip():
        return text

    lines = text.splitlines()
    cleaned_lines: list[str] = []
    for line in lines:
        stripped = line.strip()
        if not stripped:
            continue
        sentences = _SENTENCE_SPLIT_RE.split(stripped)
        deduped_sentences = _drop_consecutive_items(sentences, max_repeats)
        cleaned_lines.append(" ".join(deduped_sentences))

    deduped_lines = _drop_consecutive_items(cleaned_lines, max_repeats)
    return "\n".join(deduped_lines)


def _drop_repeats_segments(
    segments: list[dict[str, Any]],
    max_repeats: int,
) -> list[dict[str, Any]]:
    """Whisper 세그먼트 목록에서 연속 반복 세그먼트와 세그먼트 내부 반복 문장을 제거한다."""
    kept: list[dict[str, Any]] = []
    prev_key: str | None = None
    repeat_count = 0

    for seg in segments:
        raw_text = seg.get("text", "")
        cleaned_text = (
            _drop_repeats_text(raw_text, max_repeats)
            if isinstance(raw_text, str)
            else raw_text
        )
        key = _normalize(cleaned_text) if isinstance(cleaned_text, str) else ""
        if not key:
            continue
        if key == prev_key:
            repeat_count += 1
            if repeat_count <= max_repeats:
                kept.append({**seg, "text": cleaned_text})
        else:
            prev_key = key
            repeat_count = 1
            kept.append({**seg, "text": cleaned_text})
    return kept


@overload
def drop_repeats(data: str, *, max_repeats: int = 1) -> str: ...


@overload
def drop_repeats(data: list[str], *, max_repeats: int = 1) -> list[str]: ...


@overload
def drop_repeats(
    data: list[dict[str, Any]], *, max_repeats: int = 1
) -> list[dict[str, Any]]: ...


@overload
def drop_repeats(data: dict[str, Any], *, max_repeats: int = 1) -> dict[str, Any]: ...


def drop_repeats(
    data: str | list[str] | list[dict[str, Any]] | dict[str, Any],
    *,
    max_repeats: int = 1,
) -> str | list[str] | list[dict[str, Any]] | dict[str, Any]:
    """연속으로 반복되는 문장·세그먼트 환각을 제거하는 순수 함수.

    지원 입력 타입:
    - ``str``: 줄/문장 단위로 연속 반복 제거
    - ``list[str]``: 각 문자열 내부 및 연속 항목 반복 제거
    - ``list[dict]``: 각 세그먼트의 ``text`` 내부 및 연속 세그먼트 반복 제거
    - ``dict``: Whisper 결과 dict(``segments`` 및 ``text``)를 새 dict로 정제
    """
    if max_repeats < 1:
        raise ValueError("max_repeats must be >= 1")

    if isinstance(data, str):
        return _drop_repeats_text(data, max_repeats)

    if isinstance(data, list):
        if not data:
            return []
        if all(isinstance(item, dict) for item in data):
            return _drop_repeats_segments(data, max_repeats)
        if all(isinstance(item, str) for item in data):
            cleaned = [_drop_repeats_text(item, max_repeats) for item in data]
            return _drop_consecutive_items(cleaned, max_repeats)
        raise TypeError("list elements must be all str or all dict")

    if isinstance(data, dict):
        result = dict(data)
        segments = result.get("segments")
        if isinstance(segments, list) and segments:
            cleaned_segments = _drop_repeats_segments(segments, max_repeats)
            result["segments"] = cleaned_segments
            result["text"] = " ".join(
                seg["text"].strip()
                for seg in cleaned_segments
                if isinstance(seg.get("text"), str) and seg["text"].strip()
            )
        elif isinstance(result.get("text"), str):
            result["text"] = _drop_repeats_text(result["text"], max_repeats)
        return result

    raise TypeError(f"Unsupported type for drop_repeats: {type(data).__name__}")
