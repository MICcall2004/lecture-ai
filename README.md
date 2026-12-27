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

## 사용

Gemini API 키는 코드에 쓰지 않고 환경변수로 둡니다.

```bash
export GEMINI_API_KEY=...
```

녹음을 `data/<과목>/audio/`에 넣고 실행합니다.

```bash
python -m lecture_ai.cli process <과목>               # 새 녹음 → 녹취록 → 강의노트. 새 노트 경로를 출력
python -m lecture_ai.cli exam <과목>                  # 강의노트 + materials/*.pdf → data/<과목>/exam.md
python -m lecture_ai.cli transcribe <과목> <오디오>   # 녹음 하나만 전사
python -m lecture_ai.cli notes <과목> <이름>          # 녹취록 하나로 노트
```

강의자료 PDF를 `data/<과목>/materials/`에 넣으면 노트와 시험자료를 만들 때 용어 교정에 씁니다.

### 웹 화면

```bash
cd web && npm ci && npm run build
cd .. && python -m lecture_ai.cli serve
```

- 맥 브라우저에서 `http://127.0.0.1:8000`으로 접속합니다.
- 폰에서는 맥에서 `tailscale serve --bg 8000`을 실행한 뒤, 폰의 Tailscale 앱에 나오는 맥 주소(`https://<맥이름>.<tailnet>.ts.net`)로 접속합니다.
- 서버는 `127.0.0.1`에만 열려 있어 같은 와이파이의 다른 기기에서는 접속할 수 없습니다.

## 폴더 구조

```
src/lecture_ai/
  stt/       # 음성 → 텍스트 (인터페이스, 로컬 구현, 후처리)
  notes/     # 녹취록 → 강의노트
  exam/      # 강의노트 + 자료 → 시험공부 파일
  storage.py # data/ 경로 규칙
  pipeline.py # 과목 단위 처리 (녹음 하나 전사, 새 녹음 일괄 처리)
  cli.py     # 명령줄 진입점
tests/       # pytest
glossary/    # 과목별 용어집 (STT 인식률 향상용)
data/        # 녹음·녹취록·노트 (Git에 올리지 않음)
docs/        # 인수인계(HANDOFF), 검수 기준(REVIEW), 웹 계획(WEB_PLAN), 화면 시안
```

## 개발 방식

- GitHub flow: 기능마다 브랜치와 PR. `main`은 브랜치 보호(PR과 `test` 통과 필수, 관리자 포함)
- 리드(Claude Code)가 작업을 나누고, Herdr.app의 worktree마다 워커(agy 또는 Claude)가 구현
- PR마다 읽기 전용 검수 워커가 `docs/REVIEW.md` 기준으로 검수. `feat/`·`refactor/` PR은 설명 페이지와 퀴즈로 이해를 확인한 뒤 사용자가 머지
- `docs/`, `chore/` PR 중 `src/`, `web/`, `.github/`를 건드리지 않는 것은 CI 통과 시 자동 머지
- 규칙은 `CLAUDE.md`(리드)와 `AGENTS.md`(워커), 진행 상황과 결정은 `docs/HANDOFF.md`

## 진행 상황

- [x] 프로젝트 구조와 하네스 설정
- [x] STT, 강의노트, 시험공부 파일, CLI (2026-12-21 뼈대 완성: 19.5분 녹음 → 노트까지 134초, 시험자료 22초)
- [ ] 웹 화면: 맥에서 FastAPI + React, 폰은 Tailscale로 접속 (`docs/WEB_PLAN.md`)
