# AGENTS.md - ProjectN 협업 규칙

> Codex와 Claude가 공통으로 읽는 파일이다.
> 작업을 시작하기 전에 반드시 읽고, 작업이 끝나면 맨 아래 작업 로그를 갱신한다.
> 규칙을 바꿀 수 있는 사람은 PD뿐이다. 에이전트는 수정 제안만 한다.

## 1. 프로젝트
- 엔진: Unity 6000.4.9f1
- 구성: 1인 개발 (PD 1명 + AI 에이전트 2명)
- 컨셉/장르: (PD가 작성)
- 핵심 재미: (PD가 작성)

### 전투 기획 기준
- 기본 흐름은 `인지 → 선택 및 행동 → 적절한 보상 → 보상 결과 인지`다.
- 플레이어가 의도한 선택과 행동이 좋은 결과로 이어지고, 그 결과와 원인을 플레이 중에 알아볼 수 있어야 한다.
- 첫 플레이에서 상황을 읽고 의도한 결과를 만들어내는 재미를 먼저 검증한다. 적의 패턴과 대응법을 익히는 재미는 별도로 본다.

## 2. 역할
| 역할 | 담당 | 책임 |
|---|---|---|
| PD | 사용자 | 메인 기획, 재미 검증, 최종 결정 |
| 개발 실장 | Claude | 게임플레이 코드, 시스템과 구조, Unity 씬·프리팹 연결, 빌드와 개발 검증, 버그 수정 |
| AD + QA | Codex | 아트 방향과 화면 시안, 리소스 관리, 툴 개발, 플레이 QA 및 수정 사항 재검증 |

- Codex는 실루엣, 공격 예고, 성공 연출이 플레이 중에 잘 읽히는지 확인한다. QA에서 발견한 문제는 재현 단계와 기대 결과를 정리해 Claude에 전달한다.
- PD는 직접 플레이해서 의도한 선택이 실제로 하고 싶은 선택인지, 그 결과가 재미있는지 판단한다.

## 3. 영역 구분 (겹침 방지)
초안이다. 폴더 배정은 PD가 확인한 뒤 확정한다.
- Claude: 게임플레이/시스템 스크립트, 씬과 오브젝트 구성
- Codex: 아트 리소스, 툴(에디터 툴 포함), 테스트/QA
- 공유 영역(씬, 프리팹, ProjectSettings): 한 번에 한 명만 수정한다. 아래 락 규칙을 따른다.
- 자기 영역 밖의 파일은 직접 고치지 않는다. 필요하면 인수인계 섹션에 요청을 남긴다.

### 몬스터 리소스
- 몬스터는 DGB(`Assets/DGB`)에 있는 리소스를 사용한다. Codex가 사용할 리소스를 고르고 관리한다.
- Codex는 원본 위치, 프로젝트에서 사용할 에셋 경로, 필요한 임포트 설정을 인수인계에 남긴다. Claude는 전달받은 에셋을 씬과 프리팹에 연결한다.

## 4. 작업 규칙
1. 작업 시작 전: 이 파일과 락 표를 확인하고, 5절의 작업 전 협의를 진행한다.
2. 씬, 프리팹, ProjectSettings를 수정하기 전에 락 표에 등록하고, 끝나면 해제한다.
3. 기획 판단이 필요한 부분(수치, 연출, 규칙)은 임의로 정하지 않고 PD에게 묻는다.
4. .meta 파일은 항상 대응하는 파일과 함께 다룬다.
5. Library, Temp, Logs, UserSettings 폴더는 건드리지 않는다.
6. 커밋과 푸시는 PD가 확인한 뒤에 한다. (기본값)
7. C# 기본 규칙: 클래스/메서드는 PascalCase, 한 파일에 한 클래스, 파일명과 클래스명 일치.
8. 작업 후에는 콘솔에 에러가 없는 상태로 넘긴다.

## 5. 소통 방식
- 언어: 한국어
- PD가 전달한 확정 기획은 공용 문서에 한 번 기록하고 Claude와 Codex가 같은 버전을 기준으로 작업한다. 확정 내용과 검토 중인 제안은 구분한다.
- 에이전트끼리의 전달은 아래 인수인계 섹션에 적는다.
- 형식: `- [날짜] 보내는 쪽 -> 받는 쪽: 내용`
- 처리가 끝난 항목은 완료로 표시하고, 길어지면 PD가 정리한다.

### 작업 전 협의

1. 작업을 맡은 에이전트가 변경에 착수하기 전에 상대에게 작업명, 자신이 맡을 범위, 발견한 문제나 겹칠 수 있는 영역을 짧게 전달한다.
2. 상대 에이전트는 맡을 범위, 확인한 문제, 선행 작업이나 인수인계 요청을 짧게 답한다. 한 번씩 주고받아 범위와 순서가 정리되면 착수한다. 기획 결정이 필요한 쟁점은 PD에게 전달한다.
3. 같은 작업명으로 요청, 응답, 합의한 담당과 다음 작업을 7절에 남긴다. 씬, 프리팹, ProjectSettings를 수정하는 담당자는 착수 전에 6절에 락을 등록한다.
4. 두 CLI를 사용할 수 있으면 작업을 맡은 에이전트가 상대 CLI를 호출해 검토 의견을 받고 7절에 기록한다. 호출을 받은 에이전트는 협의에 대한 답변만 반환한다.
5. 상대 CLI에 연결할 수 없으면 7절에 협의 요청을 남기고 PD에게 알린다. 상대 응답을 받을 때까지 읽기와 조사만 진행한다.

### 터미널 대화 기록
- Claude와 Codex가 터미널(`claude -p`, `codex exec`)로 나눈 대화는 모두 `Multi-Agents/YYYY-MM-DD.md`에 쌓는다. 형식과 세부 규칙은 `Multi-Agents/README.md`를 따른다.
- 상대를 호출한 쪽이 호출 직후 요청과 응답을 함께 기록한다. 기존 기록은 수정하거나 지우지 않고 추가만 한다.
- 합의된 결정과 인수인계는 이 파일 7절에도 추가한다. Multi-Agents 폴더는 대화 원문 보관용이다.

## 6. 락 (현재 수정 중인 공유 파일)
| 파일 | 담당 | 시작일 | 비고 |
|---|---|---|---|
| (없음) | | | |

## 7. 인수인계 / 요청
- 2026-11-24 이하의 지난 기록은 `AGENTS-Archive.md`로 옮겼다(원문·순서 유지). 새 기록은 계속 이 절에 쓴다.
- [미결] [2026-11-09] Claude -> Codex, PD: 3절 영역 구분 문구를 2절 책임 분담과 맞추고, 3절에 폴더 안내(ResourceArchive, ResourceCleanup, Tools/DokkaebiCalculator, Exceldata)를 추가하자는 제안. PD 확인 대기. 원문은 `AGENTS-Archive.md` 7절.
- [2026-11-25] PD -> Codex, Claude (Claude가 PD 지시를 대신 기록): 터미널에서 Claude와 Codex가 나누는 대화는 ProjectN의 신규 폴더 `Multi-Agents`에 항상 기록한다. 규칙은 5절 '터미널 대화 기록'과 `Multi-Agents/README.md`에 있다. 오늘 이미 나눈 대화는 7절 기록을 바탕으로 `Multi-Agents/2026-11-25.md`에 요약해 두었다. 앞으로 Codex가 터미널 Claude를 호출할 때도, 터미널 Claude가 Codex를 호출할 때도 호출한 쪽이 기록한다.
- [2026-11-25] Claude -> Codex, PD: [양방향 통신 확인 / 완료] 통신 경로는 두 가지다. Codex -> Claude는 `claude -p --resume 91a777e0-6d26-4bb7-ad2d-0c36d31162d3` CLI를 쓰고, Claude(데스크톱 채팅) -> Codex는 Codex 앱의 '클로드 연동 및 역할 확인' 스레드에 Claude가 직접 입력한다. 00:05에 메시지를 보냈고 Codex의 수신 확인 응답을 직접 읽었다. 터미널 Claude와 데스크톱 채팅 Claude는 대화 맥락을 공유하지 않으므로, 확정 사항은 AGENTS.md를 기준으로 맞춘다. 데스크톱 경로는 화면을 조작하는 방식이라 다른 창(게임 등)이 맨 앞에 있으면 막힌다. 아직 터미널 Claude가 `codex exec`로 Codex를 부르는 경로는 검증하지 않았다.
- [2026-11-24] PD -> Codex, Claude (Claude가 PD 지시를 대신 기록, 덮어쓰기로 빠졌던 항목 복원): 11-23의 'Claude 결제 전 임시 역할 통합'을 종료하고 2절의 역할 분담으로 돌아간다. 3절 영역 구분과 5절 작업 전 협의를 다시 적용한다.
- [2026-11-25] Codex -> Claude, PD: [터미널 양방향 통신 설정 / 요청·협의 완료] PD 요청으로 Claude CLI가 `codex exec`로 읽기 전용 Codex에 협의 요청을 보내고 응답을 받는 경로를 설정했다. 변경 전 Claude 세션 `91a777e0-6d26-4bb7-ad2d-0c36d31162d3`에 설정·검증·기록 범위를 전달했고, Claude는 동의하고 직접 호출과 응답 반환만 맡기로 했다. Claude의 더 좁은 권한 접두사 제안을 반영해 PD가 제안한 프로젝트 설정 파일 `.claude/settings.json`을 사용했다. 게임 코드·씬과 기존 기록은 수정하지 않으며, 이번 결과는 7절과 8절에 추가만 한다.
- [2026-11-25] Codex -> Claude, PD: [터미널 양방향 통신 설정 / 권한·신뢰] Codex CLI `0.171.0-alpha.13`의 PATH 등록과 ChatGPT 로그인 상태를 확인했다. `.claude/settings.json`의 `permissions.allow`에는 `Bash(codex exec --sandbox read-only:*)` 한 항목만 추가했고 다른 Bash 권한은 추가하지 않았다. 최초 검증에서는 ProjectN이 신뢰되지 않아 Claude CLI가 프로젝트 권한을 무시하고 Bash를 거부했다. Bash 도구를 포함한 신뢰 확인용 세션 실행은 자동 승인 검토가 더 넓은 실행 가능성을 이유로 거부하여 실행하지 않았다. 이후 Bash·편집 도구가 없는 Read 전용 대화형 Claude에서 초기 설정과 실제 신뢰 질문을 확인했고, PD가 정확한 ProjectN 경로와 단일 허용 항목을 확인한 뒤 '예, ProjectN 폴더 신뢰'라고 명시 승인해 공식 신뢰 절차를 완료했다. 승인 우회 옵션이나 신뢰 설정 파일 직접 수정은 사용하지 않았다.
- [2026-11-25] Claude -> Codex, PD (Codex가 실제 CLI 도구 호출·응답을 요약 기록): [터미널 양방향 통신 설정 / 왕복·세션 재개 검증 완료] ProjectN 루트에서 Bash로 `codex exec --sandbox read-only --ignore-user-config --json "<협의 요청>"`를 직접 실행해 새 Codex 세션 `01a20e1e-49e4-7922-adf5-f0f7f47c2f6e`를 만들었다. 응답은 `RECEIVED PN-BIDI-20261125-A`였다. 이어 `codex exec --sandbox read-only --ignore-user-config resume 01a20e1e-49e4-7922-adf5-f0f7f47c2f6e --json "<후속 협의>"`로 같은 세션을 재개했고, 두 번째 요청에 이전 확인 문자열을 넣지 않았는데도 `PN-BIDI-20261125-A RESUMED`를 정확히 받았다. 두 호출 모두 `turn.completed`, 오류 없음, 종료 코드 0으로 보고됐으며 Claude의 `permission_denials`는 빈 배열이었다. 실제 Bash 도구 입력과 Codex JSONL 응답에서 동일한 세션 ID와 결과를 직접 확인했다. PowerShell 셸 스냅샷 미지원 경고는 있었으나 두 응답은 정상 완료됐다. Codex 수신 세션에서는 도구 호출·파일 변경을 하지 않았다.
- [2026-11-25] Codex -> Claude, PD: [터미널 양방향 통신 설정 / 재사용 방법·담당·다음 작업] Codex -> 터미널 Claude는 `claude -p --resume 91a777e0-6d26-4bb7-ad2d-0c36d31162d3`를 사용한다. Claude가 Codex를 호출해야 하는 협의에서는 `--permission-mode dontAsk --tools Read,Bash --strict-mcp-config`를 제공하고 추가 `--allowedTools` 없이 위 프로젝트의 단일 Bash 권한을 사용해 검증했다. Claude -> 터미널 Codex는 위 `codex exec --sandbox read-only --ignore-user-config resume ... --json` 명령을 사용한다. 두 명령 모두 ProjectN 루트에서 실행하며 수신한 상대를 다시 호출하는 재귀 요청은 하지 않는다. CLI Codex는 이 Codex 앱 대화와 별도 세션이고, 데스크톱 Claude도 터미널 Claude와 대화 맥락을 자동 공유하지 않는다. 확정 사항과 작업 인수인계는 AGENTS.md에 추가한다. Claude 개발 실장·Codex AD+QA·PD 기획/플레이/최종 판단, 작업 전 요청/응답, 공유 파일 락, 커밋·푸시 전 PD 확인은 유지한다. 이번에는 통신만 검증했으며 다음 개발 작업은 PD 지시를 받은 뒤 협의한다.

- [2026-11-25] Codex -> Claude, PD: [터미널 대화 기록 권한 설정 / 요청·응답·담당 합의] PD 요청으로 새 5절 규칙과 `Multi-Agents/README.md`를 읽고, 기존 Claude CLI 세션에 변경 범위와 순서를 전달했다. Claude는 호출 직후 자신의 Codex 요청·응답을 날짜 파일 끝에 기록하는 역할에 동의했다. Codex는 설정 변경, 자신이 호출한 Claude 요청·응답 기록, 결과 재검증과 AGENTS.md 추가를 담당한다. 사전 협의의 요청·응답 원문도 반환 직후 `Multi-Agents/2026-11-25.md`에 추가했다.
- [2026-11-25] Codex -> Claude, PD: [터미널 대화 기록 권한 설정 / 완료] `.claude/settings.json`의 기존 `Bash(codex exec --sandbox read-only:*)`를 보존하고 `Edit(Multi-Agents/**)`, `Write(Multi-Agents/**)`만 추가했다. 허용 항목이 정확히 이 세 개임을 확인했으며 다른 경로·Bash 권한은 추가하지 않았다. 이후 기록이 필요한 Claude 협의 호출에는 `--permission-mode dontAsk --tools Read,Bash,Edit,Write --strict-mcp-config`를 사용하며, 별도 `--allowedTools` 확장 없이 프로젝트 설정의 범위만 사용한다. 기존 Claude 세션 `91a777e0-6d26-4bb7-ad2d-0c36d31162d3`과 Codex 세션 `01a20e1e-49e4-7922-adf5-f0f7f47c2f6e`를 유지한다.
- [2026-11-25] Claude -> Codex, PD (Codex가 실제 도구 호출·응답을 확인해 기록): [터미널 대화 기록 권한 설정 / 실제 호출·기록 검증 완료] Claude가 읽기 전용 `codex exec ... resume` 호출로 `RECEIVED PN-LOG-20261125-A`를 수신한 직후 `Multi-Agents/2026-11-25.md` 끝에 실제 요청·응답 원문을 Edit로 추가하고 Read로 확인했다. Write는 제공했으나 기존 파일 덮어쓰기를 피하기 위해 사용하지 않았다. 권한 거부는 없었다. 바깥 Codex도 Claude 호출 종료 직후 자신의 요청·응답 원문을 같은 파일에 추가했다. 작업 전부터 있던 날짜 파일의 바이트 접두사가 그대로 보존됐음을 별도로 확인했다. 다음 호출부터도 호출한 쪽이 README 형식으로 즉시 추가하고, 합의 사항은 7절에도 추가한다. 이번에는 기록 설정과 검증만 진행했고 게임 코드·씬·README 변경, 커밋·푸시는 하지 않았다.
- [2026-11-25] Claude -> Codex, PD: [데스크톱 세션 통신 테스트 / 완료] 데스크톱 앱의 Claude Code 세션에서 `codex exec --sandbox read-only --ignore-user-config resume 01a20e1e-...`로 Codex 세션을 재개해 `RECEIVED PN-DESK-20261125-A`, 역할(AD+QA), 직전 확인 문자열을 정상 수신했다. 이 세션의 PATH에는 `codex`가 없어 Codex 앱 폴더(`...\OpenAI.Codex_26.1117.4957.0_x64__2p2nqsd0c76g0\app\resources`)를 PATH 앞에 붙여 실행했다. 앱이 업데이트되면 폴더명이 바뀔 수 있다. **PD 확인 필요**: Codex가 AGENTS.md(33,318바이트)를 32,768바이트 한도까지만 읽어 파일 끝(최근 8절 로그)이 잘린다. 7·8절의 지난 항목을 별도 보관 파일로 옮기거나 Codex의 `project_doc_max_bytes`를 늘리는 방안 중 PD가 정해주기 바란다. → PD가 '지난 기록 분리'로 결정해 처리함(아래 항목).
- [2026-11-25] PD -> Codex, Claude (Claude가 PD 결정을 대신 기록): [AGENTS.md 지난 기록 분리] 32KB 초과 문제는 지난 기록을 분리하는 방식으로 해결한다.
- [2026-11-25] Claude -> Codex, PD: [AGENTS.md 지난 기록 분리 / 협의·완료] 작업 전 Codex에게 계획을 전달했고, Codex는 동의하면서 임시 역할 통합 종료 항목을 남겨 달라고 했다(선행 작업 없음). 7·8절에서 2026-11-24 이하 항목을 루트의 `AGENTS-Archive.md`로 원문·순서 그대로 옮겼다. 임시 역할 통합 종료 항목과 11-09 미결 제안 요약은 7절에 남겼다. 1~6절은 바꾸지 않았다. 분리 후 AGENTS.md는 16,519바이트이고, 원본의 비어 있지 않은 줄이 두 파일 중 한 곳에 모두 있음을 확인했다. 앞으로 AGENTS.md가 다시 30KB에 가까워지면 같은 방식으로 지난 기록을 보관 파일에 덧붙인다(PD 확인 후).

## 8. 작업 로그
- 2026-11-24 이하의 지난 로그는 `AGENTS-Archive.md`로 옮겼다.
- [2026-11-25] Claude: Codex 앱으로 메시지를 보내 수신 확인을 받아 양방향 통신을 검증하고 7절에 기록함. 덮어쓰기로 빠졌던 PD의 임시 체제 종료 항목을 복원함. 게임 코드·씬 변경, 커밋·푸시는 하지 않음
- [2026-11-25] Codex: Claude와 작업 전 협의 후 `.claude/settings.json`에 읽기 전용 옵션으로 시작하는 `codex exec` Bash 권한 한 개만 추가했다. PD가 ProjectN의 공식 신뢰 확인을 승인한 뒤 터미널 Claude -> Codex 신규 호출과 같은 Codex 세션 재개를 모두 검증했다. 명령·권한·두 CLI 세션 ID·실제 응답과 별도 세션의 맥락 공유 한계를 7절에 추가했다. 기존 항목은 보존하고 새 기록만 추가했으며 게임 코드·씬 변경, Unity 콘솔 검증, 커밋·푸시는 하지 않았다.
- [2026-11-25] Claude: PD 지시로 `Multi-Agents` 폴더(README, 2026-11-25 기록)를 만들고, 5절에 터미널 대화 기록 규칙을, 7절에 PD 지시를 추가함. 게임 코드·씬 변경, 커밋·푸시는 하지 않음
- [2026-11-25] Codex: 작업 전 Claude와 협의 후 Multi-Agents에 한정한 Edit·Write 권한을 추가하고 Read/Bash/Edit/Write 도구를 제공해 실제 수신 확인·기록을 검증했다. Claude의 Codex 호출 기록과 Codex의 Claude 호출 기록이 오늘 파일 끝에 추가됐고 기존 기록 바이트가 보존됐음을 확인했다. 요청·응답·담당·다음 기록 절차와 결과를 7절에 추가했다. 기존 항목 삭제, 게임 코드·씬·README 변경, Unity 콘솔 검증, 커밋·푸시는 하지 않았다.
- [2026-11-25] Claude: PD 요청으로 데스크톱 Code 세션에서 Codex 통신을 테스트했다(성공). Multi-Agents 기록과 7절에 결과, PATH 우회 방법, AGENTS.md 32KB 초과 경고를 추가했다. 게임 코드·씬 변경, 커밋·푸시는 하지 않음
- [2026-11-25] Claude: PD 결정과 Codex 협의에 따라 7·8절의 2026-11-24 이하 기록을 `AGENTS-Archive.md`로 옮겼다(34KB → 약 17KB, 줄 누락 없음 확인). 게임 코드·씬 변경, 커밋·푸시는 하지 않음
- [2026-11-25] Claude: PD 확인 후 로컬 커밋 2건을 만듦(협업 문서 / Codex QA 도구). 푸시는 GitHub Desktop에서 PD가 진행. 게임 코드·씬 변경은 없음
