# 웹(프론트+백) 계획 (2026-12-21 사용자와 확정)

## 범위와 실행 환경
- 사용자: 나 혼자. 로그인 없음
- 실행: 내 맥에서 FastAPI 하나가 API와 빌드된 화면을 함께 내보냄. 폰은 Tailscale로 접속. Vercel은 클라우드 전환 때 재검토
  - 이유: STT(mlx-whisper)가 애플 실리콘 맥에서만 돌고, 작업이 수 분 걸리며, data/와 SQLite가 맥 디스크에 있다
- 서버 켜기: `python -m lecture_ai.cli serve` 명령으로 직접. 자동 실행(launchd)은 필요해지면
- 시작 시점: 파이프라인 뼈대 완성 후

## 기술
- 프론트: React(Vite) + 가벼운 TypeScript(API 응답 모양과 props에만 타입, 제네릭과 고급 타입 금지), `lecture-ai/web/`
  - 이유: API가 바뀔 때 프론트가 조용히 깨지는 것을 실행 전에 잡는다. 다음 학기 스프링(자바) 대비로 타입 감각을 익힌다
- 스타일: 직접 쓴 CSS + CSS 변수. "Paper & Ink" 라이트/다크 한 쌍(시안: `docs/design/paper-ink.html`, 브라우저로 열기). 제목·날짜 Noto Serif KR, 본문·버튼 Pretendard, 형광펜 노랑(다크는 호박색). 기기 다크 모드 설정을 따름
  - 접근성: 보조 글자 4.5:1 이상, 폰 버튼 44px, 폰 본문 16.5px, 키보드 포커스 링, 올리는 중/빈 화면/오류 상태, 맥은 2단 화면
  - 글꼴 파일은 앱 안에 넣는다(npm 의존성 2개 예상, web-scaffold 때 확인)
  - 이유: AI 티는 도구가 아니라 기본값(보라 그라데이션, shadcn 기본 모양)에서 나온다
- 마크다운: react-markdown + remark-gfm(표)
  - 이유: 위험한 HTML을 기본으로 막고 React 부품으로 그린다. 주간 다운로드 약 6천만 회
- 프론트 테스트: Vitest + Testing Library, CI에 `npm test` 추가
- 백엔드: FastAPI JSON API. 긴 작업은 서버 안 백그라운드 스레드 하나가 대기열을 차례로 처리(16GB 맥에서 STT 동시 실행 금지)
- 상태 저장: SQLite 파일 하나, `jobs` 테이블만(과목, 종류, 대상, 상태, 오류, 시각). 녹음/녹취록/노트는 data/ 파일 그대로
- 진행 갱신: 화면이 3초마다 강의 목록을 다시 받음(polling)
- npm 패키지 목록(2026-12-21 확정, 이 밖은 리드 승인 후 추가): react, react-dom, pretendard, @fontsource/noto-serif-kr / 개발: vite, @vitejs/plugin-react, typescript, @types/react, @types/react-dom, vitest, jsdom, @testing-library/react / feat/web-note에서: react-markdown, remark-gfm
  - eslint는 넣지 않는다. 타입 검사는 build의 tsc, React 실수는 검수 워커가 본다

## 기능 (첫 버전)
- 과목: 목록은 data/ 폴더에서 읽고, 화면에서 이름 입력으로 새 과목(영문 소문자, 숫자, `-`만)
- 녹음 올리기: 올리면 바로 자동 처리 시작. m4a, mp3, wav, aac, webm만. 500MB 제한
- 강의 이름: 파일은 날짜 기반 id(`2026-12-21-1`)로 저장. 화면에는 "날짜 · 노트 첫 줄 제목". 노트 지시문에 "첫 줄은 `# <내용 요약 제목>`" 추가
- 노트 읽기, 강의자료 PDF 올리기(materials/)
- 시험자료: 만들기 버튼, 이미 있으면 날짜 붙여 새로 저장(`exam-2026-12-21.md`), 목록에서 골라 읽기
- 실패: 오류 문구 + 다시 시도 버튼(끝난 단계는 파일이 있어 건너뜀)
- 삭제: 첫 버전에는 없음(Finder에서 직접)
- 화면 배치: 폰 기준으로 만들고 맥에서는 본문 폭 제한

## API
| 메서드 | 경로 | 하는 일 |
|---|---|---|
| GET/POST | /api/courses | 과목 목록 / 새 과목 |
| GET | /api/courses/{과목}/lectures | 강의 목록(id, 날짜, 제목, 상태, 오류) |
| POST | /api/courses/{과목}/lectures | 녹음 올리기 + 대기열 |
| POST | /api/courses/{과목}/lectures/{id}/retry | 다시 시도 |
| GET | /api/courses/{과목}/lectures/{id}/note | 노트 제목과 마크다운 |
| GET/POST | /api/courses/{과목}/materials | PDF 목록 / 올리기 |
| GET/POST | /api/courses/{과목}/exams | 시험자료 목록 / 만들기 |
| GET | /api/courses/{과목}/exams/{이름} | 시험자료 마크다운 |
- 강의 상태: queued → transcribing → writing_notes → done | failed. 작업 기록 없는 기존 강의는 노트가 있으면 done

## PR 순서 (각 테스트와 package-lock.json 제외 150줄 이하)
0. docs/web-plan (이 문서, AGENTS.md에 web/ 구조와 TS 규칙), chore/ci-web (.github, 직접 머지)
1. feat/note-title, feat/jobs-db, chore/web-scaffold
2. feat/api-courses (cli serve 포함), feat/job-worker
3. feat/api-lectures, feat/web-courses
4. feat/web-lectures, feat/web-note
5. feat/api-materials-exams, feat/web-materials-exams
6. feat/serve-web (빌드된 화면 서빙, Tailscale 접속 확인)
