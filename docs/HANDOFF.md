# 인수인계 (리드용)

## 목표
수업 내용 녹음 → 녹취록 → 강의노트 → 시험·복습용 정리본. 우선 개인용.
- 차별점: 시중 강의 정리 앱과 달리 정리하는 노력을 최대한 자동화한다. 설계 기준은 "사람이 손대는 단계를 줄이는가"
  - 최종 모습: 녹음을 data/<과목>/audio/에 넣고 명령 하나 → 노트 완성. 용어집처럼 사람이 미리 써야 하는 입력은 없앤다

## 확정된 결정
- STT: 맥 로컬 Whisper (mlx-whisper, large-v3-turbo), language="en" 고정
  - 이유: 무료, 녹음이 외부로 안 나감. M2 Air 16GB에서 충분
  - 나중에 친구들(윈도우)에게 공유할 때는 STT API 구현을 추가 (stt/base.py 인터페이스 유지)
- 환각 대책: 반복 문장 제거(cleanup.py), condition_on_previous_text=False. VAD는 필요해지면 추가
- 노트 형식: 한국어 정리 + 핵심 용어는 영어 원문 병기, 영어 녹취록 원본 보관
- 스택: 1단계 파이썬 스크립트로 파이프라인 검증 → 2단계 웹(FastAPI + React)
  - 2단계 계획과 이유는 `docs/WEB_PLAN.md`, 화면 시안은 `docs/design/paper-ink.html` (2026-12-21 사용자와 확정)
- `cli process`는 STT와 노트까지만 한다. 시험자료는 시험 직전에 `cli exam`으로 따로 만든다(2026-12-21)
- LLM: Gemini 4 Hydrogen 유료 등급 (`notes/llm.py`의 MODEL)
  - 이유: 유료 등급은 보낸 내용이 모델 개선에 쓰이지 않음. 실제 테스트에서 오인식 8개 교정, 지어낸 내용 없음. 강의 1개 약 $0.10
  - 바꿀 때는 `notes/llm.py`의 generate 함수만 수정. 같은 가격의 Gemini Helium이 벤치마크는 더 높아서 품질 문제 시 1순위 후보
- 개발 방식: GitHub flow, 리드(Claude) + 워커(agy, 개수 제한 없음), 머지는 사용자가 결정
  - 이유: 독립 작업을 한 번에 끝내기 위해 2개 제한을 없앴다(2026-12-20). 같은 파일을 건드리는 작업은 여전히 동시에 돌리지 않는다
- 코드 주석 금지(docstring은 한 줄까지)
  - 이유: 에이전트가 기존 주석을 읽고 흉내 내며 군더더기 코드를 찍어낸다(사용자 경험). "왜"는 PR 설명과 이 문서에 남긴다
- 자동 머지: `docs/`, `chore/` PR 중 `src/` 변경이 없으면 CI 통과 시 자동 머지 (`.github/workflows/ci.yml`)
  - 이유: 코드 로직이 없는 PR까지 매번 확인하는 부담을 줄인다. 코드 PR은 이해 확인 후 사용자가 머지
- 머지된 브랜치 자동 삭제: 원격은 GitHub 설정, 로컬(worktree, 브랜치)은 리드가 머지 확인 후 정리
  - 이유: 머지된 worktree가 남으면 옛 코드를 실수로 열거나 에이전트가 참고한다
  - CI 봇 머지에는 GitHub 설정이 동작하지 않아서 ci.yml에서 `gh pr merge --delete-branch`로 지운다
- `.github/` 변경 PR은 자동 머지하지 않는다
  - 이유: 자동 머지 안전장치(ci.yml)를 지우는 PR이 스스로 머지되는 것을 막는다
- 핵심 원칙: 인지부채 최소화. 머지되는 코드는 사용자가 전부 설명할 수 있어야 한다
  - 이유: AI가 쓴 코드를 이해하지 못한 채 쌓으면 나중에 고치거나 확장할 수 없다
  - 방법: 설계(시그니처+테스트) 사용자 승인 → 150줄 이하 PR → 이해 확인 질문 후 머지 (CLAUDE.md 10~13)
- 검수 워커: 작성 워커의 PR마다 읽기 전용 claude 워커가 `docs/REVIEW.md` 체크리스트로 검수하고, PR 코멘트로 `통과`/`되돌림`을 판정한다(2026-12-21)
  - 이유: 리드 혼자 PR을 차례로 검토하면 병목이 되고 리드 컨텍스트가 diff로 찬다. 작성(agy, Gemini)과 검수(Claude)의 모델을 나눠 같은 실수를 함께 놓칠 가능성을 줄인다
  - 되돌림은 1번만 한다. 작성과 검수가 끝없이 주고받는 것을 막는다. 검수 통과가 사용자 이해 확인(퀴즈)을 대신하지 않는다
- 워커 선택: 할 일이 분명하면 agy, 여러 파일의 상태와 호출 관계를 함께 이해해야 하면 Claude 워커(2026-12-21, 템플릿 PR #2와 같게)
- main 브랜치 보호: 저장소를 public으로 바꾸고 PR 필수, `test` 통과 필수, 관리자 포함, force push와 삭제 금지, 승인 리뷰 0명, 최신 main 강제 안 함(2026-12-21)
  - 이유: 에이전트가 사용자의 gh 로그인으로 일해서 관리자 예외를 두면 main 직접 push를 막지 못한다. 승인 0명과 최신 강제 없음은 docs/chore 자동 머지와 병렬 PR 머지를 막지 않기 위해서다
  - public 전환 전 이력 점검: 키, 토큰, 녹음 파일 커밋 0건. 커밋 18개의 작성자 이메일이 개인 주소라 공개됨
- agy 워커 승인: `--settings`로 worktree 신뢰, `hc send <리드ID>`, 자기 브랜치 push, `feat/`·`refactor/`의 `gh pr create`만 미리 허용한다(2026-12-21)
  - 이유: 워커당 승인 창이 3~4번 떠서 리드가 막혔다. AI가 대신 누르는 승인 워커는 안전장치를 약하게 하고 판단이 흔들려서 택하지 않았다. 정해진 허용 목록은 매번 같게 동작한다
  - `docs/`, `chore/` PR 생성은 허용하지 않는다. 자동 머지 전에 리드가 diff를 확인하는 자리다
- 워커 보고는 리드 터미널 ID를 값으로 적는다. 워커 안의 `$HC_TERMINAL_ID`는 워커 자신이다(2026-12-21)
- 뼈대 먼저: 파이프라인(STT → 노트 → 시험자료)을 끝까지 한 번 돌게 만든 뒤 품질 문제를 고친다
  - 이유: 전체가 돌아야 어느 단계의 문제가 결과에 가장 큰지 알 수 있다
- 알려진 문제는 이 문서의 "알려진 문제" 섹션에 기록한다
  - 이유: 리드가 세션 시작 때 반드시 읽는 문서라 잊히지 않는다. 많아지면 GitHub Issues로 옮긴다

## 진행 상황
- [x] 프로젝트 구조, 하네스(AGENTS.md, CLAUDE.md, 훅 2종)
- [x] feat/transcribe (PR #5): stt/base.py, cleanup.py drop_repeats, local_mlx.py
- [x] feat/storage (PR #6): storage.py course_dir/get_dir/ensure_course_dirs
- [x] chore/test-config (PR #8): pyproject.toml pythonpath. hooks.json cwd=".."는 맞음(agy 훅은 hooks.json 폴더에서 실행)
- [x] CI (PR #10): pytest + docs/chore 자동 머지. 브랜치 보호는 2026-12-21 public 전환 후 적용
- [x] explain-diff-html 스킬 (PR #11): feat/refactor PR 설명 페이지 + 퀴즈
- [x] 브랜치 자동 삭제 규칙, 주석 금지 결정 (PR #12)
- [x] chore/ci-guard (PR #13): 자동 머지 조건에서 `.github/` 변경 제외, 머지 시 `--delete-branch`
- [x] refactor/simplify-stt (PR #15): drop_repeats는 dict만, base.py는 docstring만, local_mlx.transcribe(audio_path, glossary_path=None)
- [x] feat/cli-transcribe (PR #16): `python -m lecture_ai.cli transcribe <과목> <오디오>` → data/<과목>/transcripts/<stem>.json, 이미 있으면 FileExistsError
- [x] feat/make-notes (PR #18): `python -m lecture_ai.cli notes <과목> <이름>` → data/<과목>/notes/<이름>.md. 실제 Gemini 호출로 test.json 노트 생성 확인
- [x] chore/package-install (PR #20): `pip install -e .`로 PYTHONPATH 없이 실행. 메인 .venv에 설치 완료
- [x] feat/exam-pack (PR #23): `cli exam <과목>` → data/<과목>/exam.md
- [x] feat/llm-empty-response (PR #24): Gemini 빈 응답이면 RuntimeError
- [x] feat/process (PR #25): pipeline.process_course
- [x] docs/review-worker: 검수 워커 도입 (`docs/REVIEW.md`)
- [x] docs/worker-settings (PR #27): agy 워커를 `--settings`로 실행, 리드 ID로 보고
- [x] refactor/move-transcribe-course (PR #28): transcribe_course를 pipeline.py로 옮겨 순환 import 제거
- [x] feat/cli-process (PR #29): `python -m lecture_ai.cli process <과목>` → 새 녹음을 노트까지, 새 노트 경로를 한 줄씩 출력
- [x] 뼈대 완성 (2026-12-21): 19.5분 실제 녹음으로 `cli process`(134초, 녹취록 444구간, 노트 11KB) → `cli exam`(22초, 16KB) 성공. 노트 첫 줄이 이미 `# <내용 요약 제목>`으로 나옴. 확인용 data/e2e는 삭제

## 다음 작업
1. 웹 0단계: `chore/ci-web`(CI에 `npm test`, 자동 머지 제외에 `web/`, `.github/` 변경이라 직접 머지)와 `AGENTS.md`에 `web/` 구조와 가벼운 TS 규칙 추가
2. 웹 1단계부터 `docs/WEB_PLAN.md`의 PR 순서대로 진행. feat PR마다 시그니처와 테스트 승인, 검수 워커, 퀴즈
3. 알려진 문제는 웹을 쓰면서 우선순위를 다시 정한다

## 알려진 문제
- 용어집이 첫 30초에만 적용됨: condition_on_previous_text=False이면 mlx_whisper가 구간마다 프롬프트를 비움 (mlx_whisper/transcribe.py:532-534)
  - 처음 듣는 수업은 용어집을 미리 쓸 수 없다
  - 후보: 노트 생성(LLM) 단계에서 data/<과목>/materials/ 강의자료로 용어 교정
- 한 세그먼트 안의 반복 문장("Hi. Hi. Hi.")은 drop_repeats가 지우지 않음 (PR #15). compression_ratio_threshold=2.4에 맡김. 실제 녹음으로 확인 필요
- STT 오인식 (2026-12-19 실제 녹음 19.5분 테스트): "agents"→"Asians", 인명 철자(Storey, Willison, Geoffrey). 노트 단계에서 대부분 교정됨. Geoffrey처럼 소리로 구분 불가한 것은 강의자료가 있어야 교정 가능
- STT 끝부분 무음 구간에 "you" 같은 짧은 환각 (12-19 1건, 12-21 재실행 2건). no_speech_prob이 0.00이라 그 값으로는 못 거름
- 노트: 한 문장에 영어 병기가 중복되는 곳 있음, 20분 발표에 12KB로 분량이 많은 편. 지시문(notes/prompts/notes.md)으로 조정
- 강의자료 PDF를 넣은 노트 생성은 아직 시험 안 함

## 주의
- data/는 절대 커밋·수정 금지 (수업 녹음)
- 워커 실행: Herdr.app(GUI)에서는 `herdr`가 아니라 `hc`(herdr-core CLI)를 쓴다. 사용법은 `hc --skill`.
  - 실행: CLAUDE.md 2번의 명령에서 `agy` 앞에 `env PATH=<메인 .venv/bin>:$PATH`를 붙인다
  - 확인/지시/대기: `hc ls`, `hc read <이름>`, `hc send <이름> "..."`, `hc keys <이름> enter`, `hc wait --children all`
  - agy는 `--settings`로 허용하지 않은 명령(예: `docs/`, `chore/` PR의 `gh pr create`)에서 승인 창을 띄운다
  - `herdr` CLI와 HERDR_ENV는 herdr TUI 전용이다
- worktree에는 .venv가 없다. 메인 저장소의 .venv를 PATH에 넣어 실행한다.
- 훅은 python3 기준. claude/agy는 .venv 활성화한 터미널에서 실행
