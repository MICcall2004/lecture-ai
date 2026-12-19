"""명령줄 진입점."""

import argparse
import json
from pathlib import Path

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


def main(argv: list[str] | None = None) -> int:
    """CLI 인자를 파싱해 하위 명령을 실행한다."""
    parser = argparse.ArgumentParser(prog="lecture_ai")
    subparsers = parser.add_subparsers(dest="command", required=True)

    transcribe_parser = subparsers.add_parser("transcribe")
    transcribe_parser.add_argument("course")
    transcribe_parser.add_argument("audio_path", type=Path)

    notes_parser = subparsers.add_parser("notes")
    notes_parser.add_argument("course")
    notes_parser.add_argument("name")

    args = parser.parse_args(argv)
    if args.command == "transcribe":
        output_path = transcribe_course(args.course, args.audio_path)
    else:
        output_path = generate.make_notes(args.course, args.name)
    print(output_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
