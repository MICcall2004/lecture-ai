"""cli.py 테스트."""

from pathlib import Path
import socket

import pytest

from lecture_ai import cli, pipeline, worker
from lecture_ai.exam import pack
from lecture_ai.notes import generate


def test_main_transcribe_calls_transcribe_course(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    recorded: list[tuple[str, Path]] = []

    def fake_transcribe_course(course: str, audio_path: Path) -> Path:
        recorded.append((course, audio_path))
        return tmp_path / "lec1.json"

    monkeypatch.setattr(pipeline, "transcribe_course", fake_transcribe_course)

    exit_code = cli.main(["transcribe", "cs101", "lec1.m4a"])

    assert exit_code == 0
    assert recorded == [("cs101", Path("lec1.m4a"))]


def test_main_notes_calls_make_notes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    recorded: list[tuple[str, str]] = []

    def fake_make_notes(course: str, name: str) -> Path:
        recorded.append((course, name))
        return tmp_path / "test.md"

    monkeypatch.setattr(generate, "make_notes", fake_make_notes)

    exit_code = cli.main(["notes", "eng", "test"])

    assert exit_code == 0
    assert recorded == [("eng", "test")]


def test_main_exam_calls_make_exam_pack(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    recorded: list[str] = []

    def fake_make_exam_pack(course: str) -> Path:
        recorded.append(course)
        return tmp_path / "exam.md"

    monkeypatch.setattr(pack, "make_exam_pack", fake_make_exam_pack)

    exit_code = cli.main(["exam", "eng"])

    assert exit_code == 0
    assert recorded == ["eng"]


def test_main_process_calls_process_course(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    recorded: list[str] = []

    def fake_process_course(course: str) -> list[Path]:
        recorded.append(course)
        return [tmp_path / "lec1.md"]

    monkeypatch.setattr(pipeline, "process_course", fake_process_course)

    exit_code = cli.main(["process", "eng"])

    assert exit_code == 0
    assert recorded == ["eng"]


def test_main_process_prints_each_note_path(
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
):
    def fake_process_course(course: str) -> list[Path]:
        return [tmp_path / "a.md", tmp_path / "b.md"]

    monkeypatch.setattr(pipeline, "process_course", fake_process_course)

    exit_code = cli.main(["process", "eng"])

    assert exit_code == 0
    assert capsys.readouterr().out == f"{tmp_path / 'a.md'}\n{tmp_path / 'b.md'}\n"


def test_main_process_prints_nothing_when_no_new_notes(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
):
    def fake_process_course(course: str) -> list[Path]:
        return []

    monkeypatch.setattr(pipeline, "process_course", fake_process_course)

    exit_code = cli.main(["process", "eng"])

    assert exit_code == 0
    assert capsys.readouterr().out == ""


def test_port_in_use_detects_listening_socket():
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as server:
        server.bind(("127.0.0.1", 0))
        server.listen(1)
        port = server.getsockname()[1]
        assert cli.port_in_use(port) is True

    assert cli.port_in_use(port) is False


def test_main_serve_exits_when_port_in_use(
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
):
    def fail_start_worker() -> None:
        pytest.fail("worker.start_worker가 호출되면 안 됩니다")

    monkeypatch.setattr(cli, "port_in_use", lambda port: True)
    monkeypatch.setattr(worker, "start_worker", fail_start_worker)

    exit_code = cli.main(["serve"])

    assert exit_code == 1
    assert "이미 serve가 실행 중입니다" in capsys.readouterr().out
