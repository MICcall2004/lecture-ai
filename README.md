# lecture-ai

영어 수업 녹음을 받아 적고, 강의노트와 시험공부 파일로 정리해주는 개인용 도구입니다.

## 동작 흐름

```
수업 녹음 → STT(Whisper) → 녹취록 → 강의노트(LLM) → 시험공부 파일
```

1. **STT**: 맥 로컬 Whisper(`mlx-whisper`, `large-v3-turbo`)로 영어 녹음을 텍스트로 변환
2. **후처리**: 구간 안팎 반복 문장과 앞 구간과 10초 이상 떨어진 짧은 끝 환각 제거
3. **강의노트**: LLM(Gemini)이 녹취록을 주제별로 정리 (한국어 + 영어 용어 최초 1회 병기, 고유명사 보존)
4. **시험공부 파일**: 강의노트와 강의자료 PDF를 합쳐 핵심 요약(설명 그림 포함), 용어 정리표, 예상문제, 객관식 모의시험 생성

## 웹 화면

맥(3단 스플릿 + 패널 접기/큰 화면 집중 모드)과 모바일(달력 홈 + 하단 업로드 바)을 모두 지원합니다.

### 데스크톱 — 달력 홈 · 3단 강의노트 · 큰 화면 모의시험

![달력 홈 화면](docs/images/web-home.png)

![3단 스플릿 강의노트 화면](docs/images/web-note.png)

![시험자료 큰 화면 및 객관식 모의시험 채점 화면](docs/images/web-exam.png)

### 모바일 — 달력 홈 및 과목 화면

<img src="docs/images/web-mobile.png" width="300" alt="모바일 달력 홈 화면">

## 요구 사항

- macOS (Apple Silicon)
- Python 3.11
- ffmpeg (`brew install ffmpeg`)
- Node.js / npm (웹 화면 빌드 시)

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

### 명령줄(CLI)

녹음을 `data/<과목>/audio/`에 넣고 실행합니다.

```bash
python -m lecture_ai.cli process <과목>               # 새 녹음 → 녹취록 → 강의노트. 새 노트 경로를 출력
python -m lecture_ai.cli exam <과목>                  # 강의노트 + materials/*.pdf → data/<과목>/exam.md
python -m lecture_ai.cli transcribe <과목> <오디오>   # 녹음 하나만 전사
python -m lecture_ai.cli notes <과목> <이름>          # 녹취록 하나로 노트
```

강의자료 PDF를 `data/<과목>/materials/`에 넣으면 노트와 시험자료를 만들 때 용어·고유명사 교정에 씁니다.

### 웹 서버 실행

```bash
cd web && npm ci && npm run build
cd .. && python -m lecture_ai.cli serve
```

- 달력 홈에서 날짜별 강의 확인·녹음 올리기(백그라운드 대기열 자동 처리 및 실패 시 다시 시도), 강의노트 읽기, 강의자료 PDF 올리기, 시험자료(요약·설명 그림·용어·문제·객관식 모의시험)를 지원합니다.
- 맥 브라우저에서 `http://127.0.0.1:8000`으로 접속합니다.
- 폰에서는 맥에서 `tailscale serve --bg 8000`을 실행한 뒤, 폰의 Tailscale 앱에 나오는 맥 주소(`https://<맥이름>.<tailnet>.ts.net`)로 접속합니다.
- 서버는 `127.0.0.1`에만 열려 있어 같은 와이파이의 다른 기기에서는 접속할 수 없습니다.

## 테스트

```bash
pytest
cd web && npm test
```

## 폴더 구조

```
src/lecture_ai/
  stt/        # 음성 → 텍스트 (인터페이스, 로컬 구현, 후처리)
  notes/      # 녹취록 → 강의노트 (LLM 호출, 프롬프트)
  exam/       # 강의노트 + PDF → 시험공부 파일·설명 그림·객관식 모의시험
  storage.py  # data/ 경로 규칙
  pipeline.py # 과목 단위 처리 (녹음 하나 전사, 새 녹음 일괄 처리)
  jobs.py     # SQLite 작업 대기열 저장소 (data/jobs.db)
  worker.py   # 백그라운드 작업 처리 스레드
  api.py      # FastAPI JSON API + 빌드된 웹 화면 서빙
  cli.py      # 명령줄 진입점
web/          # React(Vite) + TypeScript 화면, Vitest 테스트
tests/        # pytest
data/         # 녹음·녹취록·노트·강의자료·jobs.db (Git에 올리지 않음)
docs/         # 인수인계(HANDOFF), 검수 기준(REVIEW), 웹 계획(WEB_PLAN), 시안·스크린샷
```

## 개발 방식

- GitHub flow: 기능마다 브랜치와 PR. `main`은 브랜치 보호(PR과 `test` 통과 필수, 관리자 포함)
- 리드(Claude Code)가 작업을 나누고, Herdr.app의 worktree마다 워커(agy 또는 Claude)가 구현
- PR마다 읽기 전용 검수 워커가 `docs/REVIEW.md` 기준으로 검수하고, 웹/API PR은 `/verify`로 실제 화면 동작을 확인한 뒤 설명 페이지와 퀴즈로 이해를 확인
- `docs/`, `chore/` PR 중 `src/`, `web/`, `.github/`를 건드리지 않는 것은 CI 통과 시 자동 머지
- 규칙은 `CLAUDE.md`(리드)와 `AGENTS.md`(워커), 진행 상황과 결정은 `docs/HANDOFF.md`

## 진행 상황

- [x] 프로젝트 구조와 하네스 설정
- [x] STT, 강의노트, 시험공부 파일, CLI (2026-12-21 뼈대 완성: 19.5분 녹음 → 노트까지 134초, 시험자료 22초)
- [x] 웹 화면 첫 버전 완성 및 품질 개선 (2026-12-28): FastAPI API, SQLite 대기열·백그라운드 일꾼, STT 끝 환각 제거, PDF 기반 용어 교정, 전체 흐름 테스트 통과
- [x] 웹 화면 개편 (2026-12-28): 달력 홈, 과목 사이드바·3단 스플릿·큰 화면 집중 모드, 시험자료 탭(요약·용어·문제)
- [x] 시험자료 확장 (2026-12-28~29): 복잡한 이론 설명 그림 자동 생성(#136, #137), 객관식 모의시험 자동 채점·오답 복습(#142, #143)
- [ ] 실사용 점검: 폰에서 Tailscale 접속 및 실제 수업 녹음으로 웹 흐름 확인
