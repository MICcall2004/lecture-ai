# 인수인계 (리드용)

## 목표
수업 내용 녹음 → 녹취록 → 강의노트 → 시험·복습용 정리본. 우선 개인용.

## 확정된 결정
- STT: 맥 로컬 Whisper (mlx-whisper, large-v3-turbo), language="en" 고정
  - 이유: 무료, 녹음이 외부로 안 나감. M2 Air 16GB에서 충분
  - 나중에 친구들(윈도우)에게 공유할 때는 STT API 구현을 추가 (stt/base.py 인터페이스 유지)
- 환각 대책: 반복 문장 제거(cleanup.py), condition_on_previous_text=False. VAD는 필요해지면 추가
- 노트 형식: 한국어 정리 + 핵심 용어는 영어 원문 병기, 영어 녹취록 원본 보관
- 스택: 1단계 파이썬 스크립트로 파이프라인 검증 → 2단계 FastAPI + DB
- 개발 방식: GitHub flow, 리드(Claude) + 워커(agy, 기본 1개 최대 2개), 머지는 사용자가 결정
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

## 진행 상황
- [x] 프로젝트 구조, 하네스(AGENTS.md, CLAUDE.md, 훅 2종)
- [x] feat/transcribe (PR #5): stt/base.py, cleanup.py drop_repeats, local_mlx.py
- [x] feat/storage (PR #6): storage.py course_dir/get_dir/ensure_course_dirs
- [x] chore/test-config (PR #8): pyproject.toml pythonpath. hooks.json cwd=".."는 맞음(agy 훅은 hooks.json 폴더에서 실행)
- [x] CI (PR #10): pytest + docs/chore 자동 머지. 브랜치 보호는 private 무료 플랜이라 불가
- [x] explain-diff-html 스킬 (PR #11): feat/refactor PR 설명 페이지 + 퀴즈
- [x] 브랜치 자동 삭제 규칙, 주석 금지 결정 (PR #12)
- [x] chore/ci-guard (PR #13): 자동 머지 조건에서 `.github/` 변경 제외, 머지 시 `--delete-branch`
- [ ] refactor/simplify-stt: PR #5 과잉 설계 정리 (인지부채 상환)
- [ ] feat/make-notes (LLM 제공자 미정)
- [ ] feat/exam-pack

## 다음 작업
1. refactor/simplify-stt: drop_repeats는 Whisper 결과 dict만 받게, base.py는 docstring만, 주석 제거 (설계 승인 후)
2. 용어집 문제 결정: condition_on_previous_text=False이면 mlx_whisper가 구간마다 프롬프트를 비워서 용어집이 첫 30초에만 적용됨 (mlx_whisper/transcribe.py:532-534). 추천: 용어 교정은 노트 생성(LLM) 단계에서
3. feat/make-notes: LLM 제공자 결정 후 착수

## 주의
- data/는 절대 커밋·수정 금지 (수업 녹음)
- 워커 실행: Herdr.app(GUI)에서는 `herdr`가 아니라 `hc`(herdr-core CLI)를 쓴다. 사용법은 `hc --skill`.
  - 실행: `hc run --bg --name <이름> --cwd <worktree> env PATH=<메인 .venv/bin>:$PATH agy -i "<지시>"`
  - 확인/지시/대기: `hc ls`, `hc read <이름>`, `hc send <이름> "..."`, `hc keys <이름> enter`, `hc wait --children all`
  - agy는 새 폴더 신뢰 확인, `gh pr create`, `hc send` 실행 때 승인 창을 띄운다
  - `herdr` CLI와 HERDR_ENV는 herdr TUI 전용이다
- worktree에는 .venv가 없다. 메인 저장소의 .venv를 PATH에 넣어 실행한다.
- 훅은 python3 기준. claude/agy는 .venv 활성화한 터미널에서 실행
