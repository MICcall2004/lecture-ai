# lecture-ai

영어 수업 녹음을 받아 적고, 강의노트와 시험공부 파일로 정리해주는 개인용 도구입니다.

## 동작 흐름

```
수업 녹음 → STT(Whisper) → 녹취록 → 강의노트(LLM) → 시험공부 파일
```

1. **STT**: 맥 로컬 Whisper(mlx-whisper)로 녹음을 텍스트로 변환
2. **후처리**: 반복 문장 같은 Whisper 환각 제거
3. **강의노트**: LLM이 녹취록을 주제별로 정리 (한국어 + 영어 용어 병기)
4. **시험공부 파일**: 강의노트와 시험 자료를 합쳐 요약본과 예상문제 생성

## 요구 사항

- macOS (Apple Silicon)
- Python 3.11
- ffmpeg (`brew install ffmpeg`)

## 설치

```bash
python3.11 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
pip install -e .
```

## 폴더 구조

```
src/lecture_ai/
  stt/       # 음성 → 텍스트 (인터페이스, 로컬 구현, 후처리)
  notes/     # 녹취록 → 강의노트
  exam/      # 강의노트 + 자료 → 시험공부 파일
  storage.py # data/ 경로 규칙
  cli.py     # 명령줄 진입점
tests/       # pytest
glossary/    # 과목별 용어집 (STT 인식률 향상용)
data/        # 녹음·녹취록·노트 (Git에 올리지 않음)
```

## 개발 방식

- GitHub flow: 기능마다 브랜치를 만들고 PR로 `main`에 머지
- Herdr에서 브랜치별 worktree와 에이전트로 작업
- 하네스: `CLAUDE.md` 규칙과 pytest 훅으로 코드 수정을 검증

## 진행 상황

- [x] 프로젝트 구조와 하네스 설정
- [ ] STT (`feat/transcribe`)
- [ ] 강의노트 생성 (`feat/make-notes`)
- [ ] 시험공부 파일 생성 (`feat/exam-pack`)
- [ ] CLI

## 주의