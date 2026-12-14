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
- 개발 방식: GitHub flow, 리드(Claude) + 워커(agy, 최대 2개), 머지는 사용자가 결정

## 진행 상황
- [x] 프로젝트 구조, 하네스(AGENTS.md, CLAUDE.md, 훅 2종)
- [~] feat/transcribe: PR #5 리뷰 대기 (stt/base.py, cleanup.py drop_repeats, local_mlx.py, 테스트 20건 통과)
- [~] feat/storage: PR #6 리뷰 대기 (storage.py course_dir/get_dir/ensure_course_dirs, 테스트 24건 통과)
- [ ] feat/make-notes (LLM 제공자 미정)
- [ ] feat/exam-pack
- [ ] CI(GitHub Actions), main 브랜치 보호

## 다음 작업
1. 사용자가 PR #5, #6 머지 여부 결정
2. pyproject.toml(또는 pytest.ini)에 pythonpath = ["src"] 추가 → 테스트 파일의 sys.path 우회 코드 제거
3. .agents/hooks.json:9 의 cwd=".." 확인 (훅이 상위 폴더에서 pytest를 돌릴 수 있음)
4. feat/make-notes: LLM 제공자 결정 후 착수

## 주의
- data/는 절대 커밋·수정 금지 (수업 녹음)
- 워커 실행: herdr TUI 안에서 claude를 띄워야 HERDR_ENV=1이 되어 리드가 워커를 제어할 수 있다.
  Herdr.app(GUI) 탭에서는 HERDR_ENV가 없고 CLI로 GUI 쪽 세션을 제어할 수 없었다(2026-12-14 확인).
- worktree에는 .venv가 없다. 워커 pane에서 메인 저장소의 .venv를 activate한다.
- 훅은 python3 기준. claude/agy는 .venv 활성화한 터미널에서 실행
