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
- [ ] feat/transcribe: stt/cleanup.py(drop_repeats) + 테스트 → stt/local_mlx.py
- [ ] feat/make-notes
- [ ] feat/exam-pack
- [ ] CI(GitHub Actions), main 브랜치 보호

## 다음 작업
feat/transcribe부터. cleanup.py와 테스트를 먼저 만들어 훅이 실제로 동작하는지 확인한다.
참고 구현 초안: transcribe()는 mlx_whisper.transcribe에 initial_prompt(glossary),
condition_on_previous_text=False, compression_ratio_threshold=2.4를 넘긴다.

## 주의
- data/는 절대 커밋·수정 금지 (수업 녹음)
- 훅은 python3 기준. claude/agy는 .venv 활성화한 터미널에서 실행
