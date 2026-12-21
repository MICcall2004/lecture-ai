# lecture-ai
수업 녹음 → STT → 강의노트 → 시험공부 파일을 만드는 개인용 도구.

## 구조
src/lecture_ai/
  stt/base.py        # transcribe() 인터페이스
  stt/local_mlx.py   # 맥 로컬 Whisper 구현 (mlx-whisper)
  stt/cleanup.py     # STT 후처리(환각 제거) - 순수 함수만
  notes/generate.py  # 녹취록 -> 강의노트 (LLM)
  notes/prompts/     # 프롬프트 텍스트 파일 (코드와 분리)
  exam/pack.py       # 노트 + 시험자료 -> 시험공부 파일
  storage.py         # data/ 경로 규칙
  cli.py             # 명령줄 진입점
web/                 # React(Vite) + 가벼운 TypeScript 화면, Vitest 테스트 (계획: docs/WEB_PLAN.md)
tests/               # pytest, fixtures/에는 텍스트만 (오디오 금지)
glossary/            # 과목별 용어집, STT initial_prompt로 사용
data/<과목>/{audio,transcripts,notes,materials}/  # 사용자 데이터, .gitignore 대상, 절대 수정/삭제 금지

## 규칙
- 파이썬 3.11, 의존성은 requirements.txt에 기록
- STT는 `transcribe(audio_path) -> dict` 인터페이스 뒤에 둔다 (나중에 API로 교체 가능하게)
- 영어 수업 기준: language="en" 고정
- 코드를 바꾸면 `pytest`를 돌리고 통과시킨 뒤 끝낸다
- API 키는 코드에 쓰지 말고 환경변수로만 읽는다
- 리드가 지정한 파일 범위 밖은 수정하지 않는다. 범위 밖 수정이 필요하면 리드에게 보고한다
- PR 제목과 설명(본문)은 한국어로 쓴다. 코드, 명령어, 파일 경로는 원문 그대로 둔다
- 리드가 준 시그니처와 테스트 케이스대로만 구현한다. 요청하지 않은 추상화(Protocol, overload, 옵션, 확장 포인트)를 만들지 않는다
- 가장 단순한 구현을 고른다. PR은 테스트와 package-lock.json 제외 150줄 이하. 넘을 것 같으면 멈추고 리드에게 보고한다
- PR 설명은 다음 양식: `## 왜` / `## 어떻게 동작하나` (3줄 이내) / `## 읽는 순서` (파일 순서) / `## 일부러 안 한 것`
- 코드 로직(`src/`, `web/src/`) 변경은 반드시 `feat/` 또는 `refactor/` 브랜치를 쓴다. `docs/`, `chore/` 브랜치는 CI 통과 시 자동 머지되므로 `src/`를 건드리지 않는다. `web/`를 건드린 `chore/` PR(예: Vite 기본 뼈대)은 자동 머지되지 않고 사용자가 머지한다
- 코드에 주석(`#`)을 달지 않는다. 이름과 구조로 의도를 드러낸다. 모듈/함수 docstring은 한 줄까지만 허용

## 웹 (`web/`) 규칙
- TypeScript 타입은 API 응답 모양과 컴포넌트 props에만 쓴다. 제네릭과 고급 타입(조건부, 매핑, 유틸리티 타입)을 쓰지 않는다
- 스타일은 직접 쓴 CSS와 CSS 변수로만 한다. UI 라이브러리(Tailwind, shadcn 등)를 쓰지 않는다
- npm 의존성은 `docs/WEB_PLAN.md`에 적힌 것만 쓴다. 다른 의존성이 필요하면 멈추고 리드에게 보고한다
- `web/`를 바꾸면 `web/`에서 `npm test`를 돌리고 통과시킨 뒤 끝낸다
