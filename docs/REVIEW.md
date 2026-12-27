# 검수 워커 지시서

작성 워커가 PR을 올렸다고 보고하면 리드는 PR마다 검수 워커를 하나 실행한다.

## 실행 (리드)
```bash
hc run --bg --name review-<PR번호> --cwd <그 PR의 worktree> claude "<지시>" --model claude-sonnet-5-6 --effort medium --disallowedTools "Edit,Write,NotebookEdit" --allowedTools "Bash(gh pr diff:*),Bash(gh pr view:*),Bash(gh pr comment <PR번호>:*),Bash(hc send <리드ID>:*)"
```
지시에 넣는 것: PR 번호, 리드 터미널 ID, 승인된 함수 시그니처와 테스트 케이스, 수정 가능했던 파일 범위, "`docs/REVIEW.md`를 읽고 따른다".
지시는 `claude` 바로 뒤에 둔다. 옵션 뒤에 두면 `--disallowedTools`의 값으로 읽혀 지시가 사라진다.

## 검수 워커 규칙
- 읽기 전용이다. 파일 수정, 커밋, 푸시, 머지, 브랜치 삭제를 하지 않는다.
- `gh pr diff <번호>`와 `gh pr view <번호>`로 변경을 읽는다. 필요하면 연결된 코드를 읽는다.
- 작성 워커의 대화나 시행착오는 보지 않는다. diff와 승인된 설계만으로 판단한다.

## 체크리스트
1. 시그니처와 테스트 케이스가 승인된 설계와 같은가
2. 요청하지 않은 추상화(Protocol, overload, 옵션, 확장 포인트)가 있는가
3. 코드 주석(`#`)이 있는가, docstring이 두 줄 이상인가
4. 테스트(`tests/`, `*.test.ts(x)`)와 `package-lock.json`을 뺀 추가 줄이 150줄을 넘는가: `gh pr view <번호> --json files --jq '[.files[] | select(((.path | startswith("tests/")) or (.path | endswith("package-lock.json")) or (.path | test("\\.test\\.tsx?$"))) | not) | .additions] | add'`
5. 지정 범위 밖 파일을 건드렸는가
6. 쓸모없는 테스트가 있는가: 항상 통과하는 테스트, 구현을 그대로 베낀 기대값, mock 호출만 확인하는 테스트
7. 더 단순한 방법이 있는데 복잡하게 만들었는가
8. PR 설명이 `AGENTS.md` 양식(`## 왜` / `## 어떻게 동작하나` / `## 읽는 순서` / `## 일부러 안 한 것`)을 따르는가

## 결과
- 판정은 `통과` 또는 `되돌림` 둘 중 하나다.
- PR에 코멘트를 1개만 남긴다: `gh pr comment <번호> --body "..."`
  - 첫 줄은 `검수: 통과` 또는 `검수: 되돌림`
  - 그 아래 문제마다 한 줄: `- 파일:줄 — 문제. 고칠 방법.`
  - 칭찬, 요약, 스타일 취향은 쓰지 않는다.
- 리드에게 한 줄로 보고한다: `hc send <리드ID> "review-<번호>: 통과"` 또는 `"review-<번호>: 되돌림 <문제 수>건"`

## 되돌림 처리 (리드)
- 작성 워커에게 검수 코멘트대로 수정을 1번만 지시하고, 수정이 끝나면 같은 검수 워커에게 재검수를 맡긴다.
- 재검수도 `되돌림`이면 더 돌리지 않는다. 문제 목록과 함께 사용자에게 판단을 넘긴다.
- 검수 통과는 사용자의 이해 확인(퀴즈)을 대신하지 않는다.
