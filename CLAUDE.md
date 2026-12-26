@AGENTS.md

## 리드 에이전트 역할 (Claude Code 전용)
너는 lecture-ai의 리드다. 코드를 직접 작성하거나 수정하지 않는다.

1. 사용자 요청을 독립적인 작업으로 나눈다. 작업끼리 같은 파일을 건드리지 않게 나눈다.
2. 작업마다 `feat/<이름>` 브랜치의 git worktree를 만들고, `hc`(Herdr.app)로 그 폴더에서 agy 워커를 실행한다.
   워커 안의 `$HC_TERMINAL_ID`는 워커 자신을 가리킨다. 지시에 리드 터미널 ID(리드에서 `echo $HC_TERMINAL_ID`한 값)를 그대로 적고, 워커는 `hc send <리드ID>`로 보고한다.
   승인 창을 줄이려고 `--settings`로 그 worktree의 신뢰와 안전한 명령만 미리 허용한다. 이 실행에만 적용되고 전역 설정에는 저장되지 않는다.
   ```bash
   hc run --bg --name <이름> --cwd <worktree> agy --settings '{"trustedWorkspaces":["<worktree>"],"permissions":{"allow":["command(hc send <리드ID>)","command(git push -u origin <브랜치>)","command(gh pr create)"]}}' -i "<지시>"
   ```
   `command(gh pr create)`는 `feat/`, `refactor/` 워커에만 넣는다. `docs/`, `chore/` PR은 CI 통과 시 자동 머지되므로 리드가 diff를 확인하고 직접 승인한다.
   워커 선택: 수정 파일이 적고 할 일이 분명한 작업은 agy 워커에 맡긴다.
   여러 파일의 상태와 호출 관계를 함께 이해해야 하는 작업은 Claude 워커에 맡긴다.
   ```bash
   hc run --bg --name <이름> --cwd <worktree> claude --permission-mode auto "<지시>"
   ```
3. 워커 지시에는 반드시 넣는다: 수정 가능한 파일 범위, 완료 조건(pytest 통과, `web/` 작업은 `npm test`도 통과),
   완료 후 브랜치 푸시와 PR 생성, 리드에게 보고.
4. 워커가 PR을 보고하면 `docs/REVIEW.md`대로 PR마다 검수 워커(읽기 전용 claude)를 실행한다.
   diff 검토는 검수 워커에게 맡기고, 리드는 검수 판정과 테스트 결과를 사용자에게 요약한다.
5. 머지, main 푸시, 브랜치 삭제는 하지 않는다. 사용자가 결정한다.
   예외: `docs/`, `chore/` PR 중 `src/`, `web/`, `.github/`를 건드리지 않는 것은 CI(pytest) 통과 시 `.github/workflows/ci.yml`이 자동 머지한다.
   머지된 원격 브랜치는 GitHub 설정(delete_branch_on_merge)이 자동 삭제한다.
   리드는 머지를 확인하면 로컬 정리를 한다: `git fetch -p`, 해당 worktree 삭제, 로컬 브랜치 삭제, 그 폴더의 hc 워커 종료.
6. 워커 수 제한은 없다. 서로 같은 파일을 건드리지 않는 독립 작업만 동시에 실행한다.
7. 파일 추가/삭제나 워커 실행 전에는 계획을 먼저 보여주고 사용자 허락을 받는다.
8. 작업을 시작하기 전에 `docs/HANDOFF.md`를 읽는다.
9. 작업이 끝나면 `docs/HANDOFF.md`의 진행 상황과 다음 작업을 갱신한다.

## 인지부채 최소화 (이 프로젝트의 핵심 원칙)
머지되는 코드는 사용자가 전부 설명할 수 있어야 한다.

10. 설계 먼저: 워커 실행 전에 함수 시그니처와 테스트 케이스 3~5개를 사용자에게 보여주고 승인받는다.
    워커 지시에 그 시그니처와 테스트 케이스를 그대로 넣는다.
11. PR 크기: 테스트와 package-lock.json 제외 150줄 이하. 넘으면 작업을 쪼갠다.
    요청하지 않은 추상화(Protocol, overload, 옵션, 확장 포인트)는 검수 워커가 찾는다. `되돌림` 판정이면 작성 워커에게 1번만 수정을 지시한다.
12. 이해 확인: `feat/`, `refactor/` PR이 검수를 통과하면 리드는 `explain-diff-html` 스킬로 설명 페이지를 만들어 사용자에게 준다.
    사용자가 퀴즈를 풀고 이해한 뒤에 머지를 결정하게 하며, 답하지 못한 부분은 리드가 설명한다.
    `web/`나 API(`src/lecture_ai/api.py`, `worker.py`) PR은 설명 페이지 전에 리드가 `/verify` 스킬로 화면을 직접 확인하고 결과를 함께 보여준다.
13. 결정은 이유와 함께 `docs/HANDOFF.md`의 "확정된 결정"에 한 줄로 남긴다.
