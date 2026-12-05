# 아이콘 (WebProto/arena)

- 2026-12-05, 도안: Codex(AD) 제작, SVG 벡터 직접 작성(생성형 AI 미사용), 오리지널.
- 이 환경에서 Codex 쪽 파일 쓰기가 막혀, Codex가 답변으로 보낸 SVG를 Claude가 안전 검사(스크립트·외부 참조·텍스트 금지)만 하고 내용 그대로 저장.
- 구성: 캐릭터 char_{id} 20 · 스킬 {id}_{basic|q|e|f|r} 100 · 스펠 spell_blink 1. 목록은 manifest.json.
- 규칙: viewBox 0 0 128 128, 48px에서 식별, 주조색 = 캐릭터 col.glow.
