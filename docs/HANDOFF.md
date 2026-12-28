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
- 자동 머지: `docs/`, `chore/` PR 중 `src/`, `web/`, `.github/` 변경이 없으면 CI 통과 시 자동 머지 (`.github/workflows/ci.yml`)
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
  - 검수 워커는 Sonnet 5.6, effort medium으로 실행한다(`--model claude-sonnet-5-6 --effort medium`, 2026-12-28 사용자 지정)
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
- 남은 작업과 알려진 문제는 GitHub Issues로 관리한다(2026-12-25)
  - 이유: 16개로 늘어 문서 하나로 보기 어렵다. PR 설명의 Closes #번호로 이슈를 닫을 수 있다
- `web/` 변경 PR은 자동 머지하지 않는다. 뼈대는 `chore/web-scaffold`로 두고 사용자가 머지하며, `web/src/` 로직은 `feat/`·`refactor/`로 한다(2026-12-21)
  - 이유: 화면 코드도 사용자가 설명할 수 있어야 한다. 뼈대는 Vite 기본 파일이라 설계 승인과 퀴즈까지는 필요 없다
- npm 의존성은 `docs/WEB_PLAN.md`에 적힌 것만 쓴다(2026-12-21)
  - 이유: 의존성이 늘면 이해해야 할 코드와 보안 위험이 함께 늘어난다
- CI의 `npm test`는 기존 `test` 잡 안에 넣고, `web/package.json`이 없으면 건너뛴다(2026-12-21)
  - 이유: 브랜치 보호의 필수 검사 `test`를 바꾸지 않아도 웹 테스트가 필수가 된다
- PR 150줄 제한은 테스트와 `package-lock.json`을 빼고 센다(2026-12-22)
  - 이유: lock 파일은 npm이 자동으로 쓰는 설치 기록이라 사람이 검토할 코드가 아니다. 패키지 하나만 추가해도 수백 줄이 바뀐다
- eslint를 넣지 않는다(2026-12-21)
  - 이유: 의존성 6개와 설정 파일을 줄인다. 타입은 build의 tsc가, React 실수는 검수 워커가 본다
- `jobs.set_status`는 상태 값을 검사하지 않는다(2026-12-21)
  - 이유: 부르는 곳이 백그라운드 일꾼과 다시 시도 API 2곳뿐이다
- 개발용 프록시(`/api` → `http://127.0.0.1:8000`)를 뼈대의 `web/vite.config.ts`에 미리 넣었다(2026-12-21)
  - 이유: 나중 화면 PR들이 같은 설정 파일을 건드리지 않게 한다. `npm run dev`에서만 동작한다
- 작업 기록장은 `data/jobs.db` 파일이다. 과목 목록은 `data/`의 폴더만 센다(2026-12-21)
  - 이유: 파일까지 세면 `jobs.db`가 과목처럼 보인다
- 설계 단계에서 바로 보이는 군더더기는 빼고, 구조를 줄이는 검토는 프로토타입 완성 후에 한다(2026-12-22)
  - 이유: 코드가 없을 때 빼면 비용이 0이고, 구조 문제는 실제로 써 봐야 보인다. 머지된 군더더기는 이해할 양과 지울 비용을 함께 늘린다
- verify 스킬: 임시 폴더의 가짜 데이터로 서버를 켜고 브라우저에서 직접 눌러 확인한다. `web/`이나 API PR이 검수를 통과한 뒤, 퀴즈 전에 리드가 실행한다(2026-12-26)
  - 이유: 화면 테스트는 `fetch`를 가짜로 바꿔서 화면과 서버를 이었을 때 생기는 문제를 잡지 못한다. Playwright 테스트는 의존성이 늘어나 넣지 않는다
  - 확인 항목에 강의 목록(누르기, 다시 시도, 뒤로)을 넣었다(2026-12-27). 이유: PR #64로 강의 화면이 생겼다
  - API 서버는 `kill -INT`로 끈다(2026-12-27). 이유: 기본 `kill`(SIGTERM)은 임시 폴더를 남긴다(PR #65 검수에서 확인)
  - 실행 시점은 `CLAUDE.md` 12번에 적었다
  - 결과는 PR에 `verify: 통과` 코멘트로 남긴다(2026-12-28). 이유: 머지 워커가 이 코멘트를 머지 조건으로 본다
- 남은 이슈를 끝까지 진행하는 동안 머지 워커(scratchpad의 `merge_bot.py`, hc 워커)가 머지했다(2026-12-28 사용자 지시, 이슈 0개가 된 뒤 종료. 다시 쓸 때는 사용자 지시가 필요하다)
  - 조건: CI `test` 통과, 최신 커밋 뒤의 `검수: 통과` 코멘트, `web/`·`api.py`·`worker.py`를 바꾼 PR은 `verify: 통과` 코멘트까지. `docs/` 브랜치는 CI 자동 머지에 맡긴다
  - 이유: 사용자가 이해 확인(퀴즈)을 머지 뒤 설명 페이지로 하기로 했다. 품질 관문(검수, CI, 직접 확인)은 그대로 둔다
- STT 끝 환각은 글자가 아니라 시간 간격으로 판단한다(2026-12-28). 이유: 실제 녹음은 ` you`, 합성 실험은 `Thank you.`로 글자가 달랐지만 둘 다 앞 말과 15~20초 떨어져 있었다. mlx의 `hallucination_silence_threshold`는 효과가 없고 2배 안팎 느렸다
- 용어 교정은 용어집이 아니라 노트 단계의 강의자료 PDF로 한다(2026-12-28). 이유: 사람이 미리 쓰는 입력을 없애는 목표에 맞고, 실제 Gemini로 Jeffrey → Geoffrey 교정을 확인했다
- 폰 접속은 서버를 `127.0.0.1`에 둔 채 `tailscale serve`로 한다(2026-12-28). 이유: 로그인이 없어 `0.0.0.0`으로 열면 같은 와이파이의 누구나 쓸 수 있다
- 구조 다이어트(#51)에서 CLI 4명령·`process_course`와 `writing_exam`·`updated_at`은 유지한다(2026-12-28). 이유: CLI는 "audio/에 넣고 명령 하나" 목표이자 노트를 다시 만드는 유일한 방법이고, 두 값은 끊긴 시험 작업 복구와 실패 시각 확인에 쓴다
- 노트 지시문은 분량을 줄여도 사람 이름, 논문·제품 이름은 본문에 남긴다(2026-12-28, #90). 이유: 분량 15% 규칙 뒤 전체 흐름 테스트에서 Lamport, Castro, Liskov가 본문에서 빠졌다
- 화면은 토스풍 시안(`docs/design/toss-calendar.html`)으로 확정하고 Noto Serif를 제거했다(2026-12-28). 이유: 사용자가 시안 여러 개 가운데 골랐다
- 달력은 과목 홈(첫 화면)에 두고, 날짜를 눌러야 올리기 버튼이 보이며 새 과목은 올리기 창에서 만든다(2026-12-28, 사용자 지정)
- 녹음은 지난 날짜로 올릴 수 있고, 강의 번호는 `audio`, `transcripts`, `notes` 어디에도 없는 번호를 고른다(2026-12-28). 이유: 일꾼이 이미 있는 파일을 건너뛰어 옛 노트가 붙는 것을 막는다
- 홈 정보는 `GET /api/summary`로 받고 `/api/courses`는 그대로 둔다(2026-12-28). 이유: `verify` 안전장치가 `/api/courses` 모양에 기대기 때문이다
- 시험자료는 `### 문제 N.`과 `**모범 답안**` 모양을 약속하고, 모양이 다르면 글 전체를 보여준다(2026-12-28)
- 시험 핵심 포인트는 노트 지시문의 인용문으로 만든다(2026-12-28). 이전에 만든 노트에는 없다
- 이번 화면 개편은 CI, 검수, 직접 확인을 통과한 PR을 리드가 머지했다(2026-12-28, 사용자 지시이며 이 작업에 한함). 설명 페이지는 머지 뒤에 드린다
- 시험자료 요약 탭은 주제마다 카드로 나누고 작은 제목을 한 줄로 둔다(2026-12-28, 사용자가 시안에서 선택). 이유: 한 카드에 이어져 있으면 주제 구분이 안 보인다
- '시험 출제 언급'은 강사나 PDF가 시험에 나온다고 직접 말한 경우만 표시하고, 출처(녹음 시각·PDF 쪽)와 원문 인용을 함께 보여준다(2026-12-28). 이유: 시각과 쪽수는 AI가 옮겨 적어 틀릴 수 있다. 상자 색은 CSS `blockquote:has(h5)`로 나눈다
- 폭 1100px 이상은 과목 사이드바·목록·문서 3단, 그 미만은 기존 화면이다(2026-12-28, 사용자가 시안 선택). 새 과목은 사이드바에서도 만든다. 폭은 CSS가 아니라 `useWide`로 나눈다. 이유: 폰 화면이 그대로이고 폰에서는 사이드바가 생기지 않아 같은 정보를 두 번 읽지 않는다
- 시험자료 설명 그림은 글 모델이 `[[그림: 캡션 | 설명]]` 표시를 남기고 코드가 `gemini-nano-banana-3`(1K JPEG)를 불러 채운다. 최대 3장, 그림 안 글자는 영어, 캡션은 한국어(2026-12-28). 이유: 실패해도 글은 남고 비용 상한을 코드로 막는다. 장당 표시 가격은 $0.0336이며 생각 토큰 요금은 확인하지 못했다
- 객관식 모의시험은 시험자료와 따로 `exam_quizzes/<이름>.json`(4지선다 20문항)으로 만들고, 보기 순서는 코드가 섞으며, 점수는 저장하지 않는다(2026-12-29). 이유: 마크다운에서는 정답을 확실히 읽을 수 없고, 문제 생성이 실패해도 시험자료는 남아야 한다. 호출 1번에 약 $0.09가 든다(1회 시험 기준 추정)
- 시간표는 사진(Gemini 추출) 또는 직접 입력으로 만들고 확인 후 저장해야 `data/timetable.json`에 쓴다. 에브리타임 URL은 비공식이라 쓰지 않는다(2026-12-29)
- 과목 폴더 이름은 영문 그대로 두고 화면에는 시간표의 한글 이름을 보인다. 새 시간표는 통째로 교체하고 과목 폴더는 지우지 않는다. 녹음에 시각이 없어 추천은 요일 기준이며 오늘만 가까운 수업이 위다(2026-12-29)
- 과목 색은 저장하지 않고 시간표 순서(8색 반복)로 계산한다. 달력은 녹음이 채운 점, 수업만이 빈 점이며 빈 점은 학기 시작일·종료일이 있을 때만 학기 안에 찍는다. 공휴일·휴강은 다루지 않는다(2026-12-29)
- #128은 PR별 검수 대신 A~F를 모두 만든 뒤 한 번에 검수했고, CI를 통과한 PR을 리드가 머지했다(2026-12-29, 사용자 지시이며 이 작업에 한함). 최종 검수에서 4건이 나와 PR #152로 고쳤다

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
- [x] docs: README에 사용법, 개발 방식, 진행 상황 (PR #32)
- [x] harness-template PR #3(ci.yml 빈칸을 YAML 주석으로 바꿔 push마다 뜨던 CI 실패 해결), PR #4(README에 Claude 워커, 브랜치 보호 주의)
- [x] git 전역 이메일을 GitHub noreply 주소로 바꿈. 이미 공개된 개인 이메일 커밋 18개는 그대로 두기로 함(2026-12-21)
- [x] 뼈대 완성 (2026-12-21): 19.5분 실제 녹음으로 `cli process`(134초, 녹취록 444구간, 노트 11KB) → `cli exam`(22초, 16KB) 성공. 노트 첫 줄이 이미 `# <내용 요약 제목>`으로 나옴. 확인용 data/e2e는 삭제
- [x] docs/web-rules (PR #33): AGENTS.md에 `web/` 구조와 웹 규칙, 자동 머지 규칙 문서에 `web/` 추가(CI 반영은 `chore/ci-web`)
- [x] chore/ci-web (PR #34): CI에 `npm test`(web/package.json 있을 때만), 자동 머지 제외에 `web/`. PR #38에서 처음 실제 동작 확인
- [x] docs/web-rules-fix (PR #35): #33 검수 반영, CI 자동 머지 구멍 기록
- [x] feat/note-title (PR #36): 노트 지시문에 첫 줄 `# 제목`, `notes.generate.note_title(markdown) -> str | None`
- [x] feat/jobs-db (PR #37): `jobs.py`의 add_job, set_status, next_queued, list_jobs. 호출마다 SQLite 연결을 열고 닫음
- [x] chore/web-scaffold (PR #38): `web/` Vite + React + TS + Vitest, 글꼴, paper-ink 색 변수, 개발 프록시. eslint 없음
- [x] docs/handoff-stage1 (PR #39): 웹 1단계 기록, 줄 수 규칙에서 package-lock.json 제외
- [x] feat/job-worker (PR #40): 대기열 작업 하나를 처리하는 `worker.run_job`, `run_next`
- [x] feat/api-courses (PR #42): 과목 목록·만들기 API (`api.create_app(data_dir)`)
- [x] feat/web-courses (PR #60): 과목 목록과 새 과목 만들기 화면
- [x] feat/api-lectures (PR #61): 강의 목록·업로드·다시 시도·노트 API
- [x] docs/verify-skill-design (PR #62): verify 스킬 설계 기록
- [x] feat/serve-worker (PR #63): `cli serve`가 켜질 때 `worker.start_worker()`로 대기열 처리 스레드 하나, 끊긴 작업은 `jobs.requeue_interrupted`로 되돌림
- [x] feat/web-lectures (PR #64): 과목을 누르면 강의 목록, 3초 polling, 다시 시도
- [x] feat/verify-skill (PR #65): `.claude/skills/verify/`(SKILL.md, serve_demo.py). 검수 1번 되돌림(CI의 uvicorn import, `kill -INT`)
- [x] docs/verify-usage (PR #71): `CLAUDE.md` 12번에 verify 실행 시점
- [x] 2026-12-28 main 기준 웹 화면을 가짜 데이터로 띄워 사용자가 직접 확인
- [x] feat/worker-guard (PR #73): 일꾼 반복이 예외에도 계속 돌고, `serve`는 포트 8000이 차 있으면 일꾼을 켜지 않고 종료(#69, #70)
- [x] feat/api-materials (PR #74): 강의자료 PDF 목록·올리기 API, 파일 이름은 `Path(name).name`, 같은 이름 409
- [x] feat/web-upload (PR #76): 녹음 올리기 화면, 같은 날 강의 id 부제(#66), 다시 시도 중복 막기(#67), 오류 문구 2줄(#68)
- [x] feat/api-exams (PR #77): 시험자료 API(`exam`, `exam-YYYY-MM-DD`, `-N`), 일꾼의 `kind="exam"` 작업(`writing_exam`)
- [x] feat/web-note (PR #78): 강의노트 읽기 화면(`react-markdown`, `remark-gfm`)
- [x] feat/stt-cleanup (PR #79): 구간 안 반복 문장 제거(#53), 끝 환각은 앞 구간과 10초 이상 떨어진 3단어 이하 마지막 구간을 지움(#55)
- [x] chore/ci-quote-path (PR #80): 자동 머지 검사의 비ASCII 경로·rename 구멍(#58)
- [x] feat/notes-prompt (PR #81): 노트 영어 병기 1회·분량 15% 안팎(#56). 실제 Gemini로 11,966 → 6,019바이트. PDF 철자 교정 확인으로 #52, #54, #57 닫음
- [x] feat/serve-web (PR #82): `web/dist`가 있으면 서버가 화면도 내보냄. 폰은 `tailscale serve --bg 8000`
- [x] feat/web-materials (PR #83), feat/web-exams (PR #84): 강의자료·시험자료 화면, `NoteView({ url, onBack })`로 노트와 시험자료를 함께 읽음(#48)
- [x] 2026-12-28 웹 계획 첫 버전 기능 완성. 합친 main에서 pytest 116, npm test 37, 빌드 통과
- [x] docs/handoff-web-done (PR #85): verify 확인 항목 1~10, README `npm ci`
- [x] 구조 다이어트 #51: refactor/api-dedupe (PR #86, -17줄), refactor/web-dedupe (PR #87, `FileUpload.tsx`, App `noteUrl` 하나), refactor/remove-glossary (PR #88, `transcribe(audio_path)`), refactor/test-dedupe (PR #89)
- [x] 2026-12-28 전체 흐름 테스트: 합성 강의 2개(76초, 56초) + 용어 PDF로 웹에서 올리기 → 진짜 일꾼(mlx STT, Gemini 노트 2번) → 시험자료(Gemini 1번) → 읽기까지 통과. 강의당 약 30초, 시험자료 약 40초. PDF로 Angaro → Ongaro, EPD → etcd 교정. 결과물은 로컬 `~/lecture-ai-explanations/2026-12-28-e2e/`
- [x] feat/notes-names (PR #91): 노트 본문에 고유명사 남기기(#90)
- [x] 2026-12-28 열린 이슈 0개, 열린 PR 0개. main에서 pytest 109, npm test 34, 빌드 통과
- [x] 2026-12-28 화면 개편(이슈 #94~#105, PR #107~#117·`chore/ui-cleanup`): 토스풍 테마·과목 홈 달력·지난 날짜 올리기(`lecture_date`)·올리기 창·과목 탭 화면·노트/시험자료 읽기 화면·`/api/summary`·`verify`·문서 정리 완료
- [x] feat/web-exam-card (PR #119): 밝은 화면에서 '답 보기' 버튼과 문제 구분선이 안 보이던 시험 읽기 화면 수정. 390px 폭에서 홈·과목·노트·시험 읽기·올리기 창 확인
- [x] feat/web-summary-cards (PR #121): 시험자료 요약 탭 주제별 카드
- [x] feat/exam-hints (PR #123), feat/web-exam-hints (PR #125): 시험 출제 언급, 시험자료 핵심 포인트 상자, ⓘ, 이름·날짜 줄. 가짜 녹취록·PDF로 실제 Gemini 3번 확인. 결과는 `data/gemini-demo`(사용자 요청으로 만든 가짜 데이터 과목, 지워도 됨)
- [x] 맥 3단 화면 (PR #129~#132, #134): 새 과목 입력칸 분리, 3단 뼈대, 목록 칸 모양과 열어 둔 행 표시, 패널 접기와 큰 화면, 시험 카드 모양. 검수와 화면 확인 뒤 리드가 머지(사용자 승인)
- [x] feat/web-exam-images (PR #136), feat/exam-images (PR #137): 시험자료 설명 그림(#124). 가짜 데이터로 실제 Gemini 전체 호출을 두 번 확인(첫 번은 그림 표시 0개라 지시문을 고침). 검수와 화면 확인 뒤 리드가 머지(사용자 승인)
- [x] feat/quiz-server (PR #142), feat/quiz-web (PR #143): 객관식 모의시험(#126). 가짜 데이터로 실제 Gemini 전체 호출 1번 확인. 검수와 화면 확인 뒤 리드가 머지(사용자 승인)
- [x] 시간표 연동(#128): PR #145, #146, #148~#152. 가짜 시간표와 사용자의 실제 시간표(7과목)로 사진 추출 확인. 한계: 추출은 기존 폴더 이름을 모르므로 저장 전에 "폴더 이름"을 확인한다. 학기 시작·종료일은 뒤에 #156에서 넣었다
- [x] 버그 #139(PR #154): 한글·공백 이름 과목의 시험자료 그림 404 수정
- [x] 과목 색과 학기 달력: PR #156~#160. 임시 데이터로 화면 확인(넓은 화면, 390px). 실제 iPhone 미확인. 설명 페이지 `2026-12-29-color-calendar.html`

## 다음 작업
1. 남은 화면 확인: 실제 iPhone에서 열어 보기(사용자, `tailscale serve --bg 8000`)
2. 실제 수업 녹음으로 웹에서 한 번 돌려 보기(사용자). 노트 분량(15%)과 고유명사 규칙이 긴 강의에서도 맞는지 본다
3. 설명 페이지(`~/lecture-ai-explanations/2026-12-28-*.html`, `2026-12-29-quiz.html`, `2026-12-29-timetable.html`)로 이번에 머지된 코드 이해 확인(사용자)
4. 삭제 기능 #141: 설계 승인 대기. 과목 삭제 시 시간표 항목 처리와 `data/.trash/`가 과목 목록에 안 보이게 하는 것을 정해야 한다

## 알려진 문제
GitHub Issues의 bug 라벨로 옮겼다(2026-12-25). 새 문제도 이슈로 만든다.

## 주의
- data/는 절대 커밋·수정 금지 (수업 녹음)
- 워커 실행: Herdr.app(GUI)에서는 `herdr`가 아니라 `hc`(herdr-core CLI)를 쓴다. 사용법은 `hc --skill`.
  - 실행: CLAUDE.md 2번의 명령에서 `agy` 앞에 `env PATH=<메인 .venv/bin>:$PATH`를 붙인다
  - 확인/지시/대기: `hc ls`, `hc read <이름>`, `hc send <이름> "..."`, `hc keys <이름> enter`, `hc wait --children all`
  - agy는 `--settings`로 허용하지 않은 명령(예: `docs/`, `chore/` PR의 `gh pr create`)에서 승인 창을 띄운다
  - `herdr` CLI와 HERDR_ENV는 herdr TUI 전용이다
- worktree에는 .venv가 없다. 메인 저장소의 .venv를 PATH에 넣어 실행한다.
- 훅은 python3 기준. claude/agy는 .venv 활성화한 터미널에서 실행
- 워커 운영 함정 (2026-12-21에 실제로 겪음)
  - 워커가 돌 때 리드가 질문 창(AskUserQuestion)을 띄워 두면 워커의 `hc send` 보고가 `blocked (question)`로 실패하고 다시 오지 않는다. 질문은 워커가 끝난 뒤에 한다
  - agy 시작 직후의 `blocked (auth)` 알림은 `--settings`로 신뢰를 넘겼으면 오탐이다. `hc read`로 화면만 확인한다
  - 워커가 명령을 `&&`로 이으면 `--settings` 허용 목록과 안 맞아 승인 창이 뜬다. 지시서에 "명령은 하나씩 따로 실행한다"를 넣는다
  - zsh에서 공백 든 변수를 따옴표 없이 `hc run`에 넣으면 워커가 조용히 시작되지 않는다. `env PATH=...`를 직접 적는다
  - 실제 Gemini 호출은 `GEMINI_API_KEY`가 `~/.zshrc`에만 있어 `zsh -i -c '...'`로 실행한다. 키 값은 출력하지 않는다
