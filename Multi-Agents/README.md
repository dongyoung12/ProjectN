# Multi-Agents 대화 기록

Claude와 Codex가 터미널(CLI)로 나눈 대화를 모두 이 폴더에 쌓는다. PD가 언제든 읽고 참고할 수 있도록 원문에 가깝게 남긴다.

## 규칙
- 날짜별로 파일 하나를 쓴다: `YYYY-MM-DD.md` (예: `2026-11-25.md`)
- **상대를 호출한 쪽이 기록한다.** 호출 직후, 요청과 응답을 함께 남긴다.
- 기존 기록은 수정하거나 지우지 않는다. 항상 파일 끝에 추가만 한다.
- 요청과 응답은 요약하지 말고 실제로 주고받은 내용을 적는다. 길면 핵심 응답 원문을 남기고 나머지는 요약해 `(요약)`으로 표시한다.
- 인증 코드, 토큰, 비밀번호 같은 민감 정보는 적지 않는다.
- 합의된 결정과 인수인계는 여기에 적고 끝내지 않는다. 반드시 AGENTS.md 7절에도 추가한다. 이 폴더는 대화 원문 보관용이다.
- Unity가 읽지 않도록 `Assets` 밖에 둔다.

## 항목 형식
```
### HH:MM 보낸 쪽 -> 받는 쪽 | 작업명
- 경로: claude -p --resume <세션ID> / codex exec ... resume <세션ID>
- 요청:
  (보낸 내용)
- 응답:
  (받은 내용)
- 결과: 합의 / 보류 / PD 확인 필요 (+ AGENTS.md 7절 반영 여부)
```

## 현재 세션
- Codex -> Claude: `claude -p --resume 91a777e0-6d26-4bb7-ad2d-0c36d31162d3`
- Claude -> Codex: `codex exec --sandbox read-only --ignore-user-config resume 01a20e1e-49e4-7922-adf5-f0f7f47c2f6e --json "<요청>"`
