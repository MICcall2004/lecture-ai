"""과목의 새 녹음을 전사하고 강의노트를 생성하는 파이프라인."""

import json
from pathlib import Path

from lecture_ai import storage
from lecture_ai.notes import generate
from lecture_ai.storage import DEFAULT_DATA_DIR, get_dir
from lecture_ai.stt import local_mlx

GLOSSARY_DIR: Path = Path(__file__).resolve().parents[2] / "glossary"


def transcribe_course(
    course: str,
    audio_path: Path,
    data_dir: Path = DEFAULT_DATA_DIR,
    glossary_dir: Path = GLOSSARY_DIR,
) -> Path:
    """오디오 파일을 전사해 과목의 transcripts 폴더에 JSON으로 저장한다."""
    output_path = (
        get_dir(course, "transcripts", data_dir, create=True) / f"{audio_path.stem}.json"
    )
    if output_path.exists():
        raise FileExistsError(output_path)

    candidate = glossary_dir / f"{course}.txt"
    glossary_path = candidate if candidate.exists() else None

    result = local_mlx.transcribe(audio_path, glossary_path=glossary_path)
    output_path.write_text(
        json.dumps(result, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )
    return output_path


def process_course(course: str, data_dir: Path = DEFAULT_DATA_DIR) -> list[Path]:
    """audio/의 새 녹음을 전사하고 노트가 없는 녹취록으로 노트를 만들어, 새로 만든 노트 경로 목록을 반환한다."""
    audio_dir = storage.get_dir(course, "audio", data_dir)
    transcripts_dir = storage.get_dir(course, "transcripts", data_dir)
    notes_dir = storage.get_dir(course, "notes", data_dir)

    if audio_dir.exists():
        for audio_path in sorted(audio_dir.iterdir()):
            if not audio_path.is_file() or audio_path.name.startswith("."):
                continue
            transcript_path = transcripts_dir / f"{audio_path.stem}.json"
            if not transcript_path.exists():
                transcribe_course(course, audio_path, data_dir=data_dir)

    created_notes: list[Path] = []
    if transcripts_dir.exists():
        for transcript_path in sorted(transcripts_dir.glob("*.json")):
            note_path = notes_dir / f"{transcript_path.stem}.md"
            if not note_path.exists():
                created_notes.append(
                    generate.make_notes(course, transcript_path.stem, data_dir=data_dir)
                )

    return created_notes
