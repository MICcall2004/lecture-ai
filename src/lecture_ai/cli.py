"""명령줄 진입점."""

import argparse
from pathlib import Path

from lecture_ai import pipeline, worker
from lecture_ai.exam import pack
from lecture_ai.notes import generate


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

    exam_parser = subparsers.add_parser("exam")
    exam_parser.add_argument("course")

    process_parser = subparsers.add_parser("process")
    process_parser.add_argument("course")

    subparsers.add_parser("serve")

    args = parser.parse_args(argv)
    if args.command == "serve":
        import uvicorn
        from lecture_ai import api

        worker.start_worker()
        uvicorn.run(api.create_app(), host="127.0.0.1", port=8000)
        return 0
    if args.command == "process":
        for note_path in pipeline.process_course(args.course):
            print(note_path)
        return 0
    if args.command == "transcribe":
        output_path = pipeline.transcribe_course(args.course, args.audio_path)
    elif args.command == "notes":
        output_path = generate.make_notes(args.course, args.name)
    else:
        output_path = pack.make_exam_pack(args.course)
    print(output_path)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
