# AGENTS.md - ProjectN 협업 규칙

> Claude와 Codex가 작업 전에 반드시 읽는 공통 규칙이다. 규칙은 PD만 바꾸고, 에이전트는 제안만 한다.
> 대화 원문은 `Multi-Agents/`, 지난 기록은 `AGENTS-Archive.md`에 둔다.

## 1. 프로젝트
- Unity 6000.4.9f1, 1인 개발(PD + Claude + Codex). 컨셉·핵심 재미: (PD 작성)
- 전투 기획 기준: `인지 → 선택·행동 → 적절한 보상 → 결과 인지`. 의도한 선택과 행동이 좋은 결과로 이어지고, 그 결과와 원인을 플레이 중에 알아볼 수 있어야 한다. 첫 플레이에서 상황을 읽고 의도한 결과를 만드는 재미를 먼저 검증하고, 패턴을 익히는 재미는 따로 본다.

## 2. 역할과 영역
| 담당 | 책임 | 파일 영역 |
|---|---|---|
| PD | 메인 기획, 재미 검증(직접 플레이), 최종 결정 | - |
| Claude (개발 실장) | 게임플레이 코드·시스템, 씬·프리팹 연결, 빌드·개발 검증, 버그 수정 | 게임플레이/시스템 스크립트, 씬 구성 |
| Codex (AD + QA) | 아트 방향·시안, 리소스 관리, 툴, 플레이 QA·재검증 | 아트 리소스, 툴(에디터 툴 포함), 테스트 |

- 영역 배정은 초안이며 PD가 확인한 뒤 확정한다. 자기 영역 밖 파일은 고치지 않고 7절에 요청한다.
- Codex는 실루엣·예고·성공 연출이 읽히는지 보고, 문제는 재현 단계와 기대 결과로 Claude에 전달한다.
- 몬스터는 `Assets/DGB`를 쓴다. Codex가 고르고 관리하며 원본 위치·사용 경로·임포트 설정을 7절에 남기면, Claude가 씬·프리팹에 연결한다.

## 3. 작업 규칙
1. 시작 전: 이 파일과 락 표 확인 → 작업 전 협의(5절).
2. 씬·프리팹·ProjectSettings는 수정 전 6절에 락 등록, 끝나면 해제. 한 번에 한 명만.
3. 기획 판단(수치·연출·규칙)은 임의로 정하지 않고 PD에게 묻는다.
4. .meta는 항상 짝 파일과 함께. Library, Temp, Logs, UserSettings는 건드리지 않는다.
5. 커밋·푸시는 PD 확인 후(기본값).
6. C#: 클래스·메서드는 PascalCase, 한 파일 한 클래스, 파일명 = 클래스명. 넘길 때 콘솔 에러 0.
7. 작업 로그는 `WORKLOG.md` 끝에 한 줄. 이 파일에는 규칙·락·인수인계만 둔다.

## 4. 소통
- 한국어. PD 확정 기획은 공용 문서에 한 번 기록하고 둘이 같은 버전을 기준으로 삼는다. 확정과 검토 중 제안은 구분한다.
- 인수인계 형식: `- [날짜] 보내는 쪽 -> 받는 쪽: 내용`. 끝난 항목은 완료로 표시하고, 길어지면 PD가 정리한다.

## 5. 협의와 기록
**작업 전 협의**
1. 맡은 쪽이 작업명·범위·발견한 문제·겹칠 영역을 짧게 전달하고, 상대가 범위·문제·선행 요청으로 답한다. 범위와 순서가 정리되면 착수한다. 기획 쟁점은 PD에게.
2. 상대 CLI를 쓸 수 있으면 호출해 검토받는다(호출받은 쪽은 답변만). 연결이 안 되면 7절에 요청을 남기고 PD에게 알린 뒤, 상대 응답까지 읽기·조사만 한다.
3. 상대가 사용량 한도에 걸리면 혼자 진행할지 PD에게 먼저 묻고, PD가 승인할 때만 진행한다. 상대 확인이 빠진 부분은 7절에 표시해 한도가 풀린 뒤 확인받는다.

**심층 협의** (PD 결정에 영향을 주는 기획·분석·구조·범위 작업)
1. 최소 2라운드: 1라운드에 초안·근거·자기 반론, 2라운드에 핵심 반론에 답해 결론 갱신. 새 근거나 비교안이 있을 때 더 이어 간다.
2. 검토자는 동의하려고 동의하지 않는다. 약한 근거와 대안을 먼저 짚고, 주요 주장을 `근거 충분 / 가설 / 틀림·수정 필요`로 판정한다. 가설에는 담당·확인 방법·판단 기준을 적는다.
3. 실험이나 PD 결정이 필요한 쟁점은 각 입장과 판단에 필요한 근거를 남긴다.
4. PD 보고는 `확정 / 가설 / 남은 이견`과 상대 검토 여부를 표시한다. 검토 전 결론은 잠정안이고, 협의가 막히면 작업 전 협의 2·3번을 따른다.
5. 단순 확인·통신·기록은 1라운드.

**기록**
- CLI 대화는 호출한 쪽이 직후에 요청과 응답을 함께 `Multi-Agents/YYYY-MM-DD.md`에 추가만 한다(형식은 그 폴더 README).
- 합의된 결정과 인수인계는 7절에도 적는다. 작업 전 협의는 같은 작업명으로 요청·응답·합의한 담당·다음 작업을 7절에 남긴다.

**세션 전환**
- 자동 요약(압축)이 한 번이라도 일어나면 PD에게 새 세션을 제안하고, `Multi-Agents/Handoff/YYYY-MM-DD-작업명.md`(양식은 그 폴더 README)에 인수인계를 저장한다. 확정 사항은 7절에 먼저 적는다.
- 새 세션은 AGENTS.md를 먼저 읽고 인수인계 문서를 읽는다. 기준은 AGENTS.md다. PD가 계속하라면 그대로 진행.

## 6. 락
| 파일 | 담당 | 시작일 | 비고 |
|---|---|---|---|
| (없음) | | | |

## 7. 인수인계 / 요청
형식: 한두 줄, 세부는 `Multi-Agents/날짜.md`. 끝난 항목은 `AGENTS-Archive.md`로 옮긴다. 12-05 이전 전문도 Archive에 있다.

**확정 방향**
- [12-05 PD] 백뷰 3D 액션 PvP(4대4·5대5), 캐릭터 20종 오리지널. 지금은 전투부터, 승리조건·전략 구조는 PD 검토 중. 기존 게임 재현·리소스 추출 금지.
- [12-05 PD] 웹 프로토 `WebProto/arena`(게시 https://claude.ai/artifact/VNPLa7HYHjSpHWcwwQnU8D). 이전 프로토는 전부 폐기.
- [12-05 PD] 실사풍 20종이 기본 모델. 원본은 main `WebProto/arena/assets/realistic`, 게시본은 아티팩트 에셋(/_blob/)으로 올림(게시 사이트는 외부 주소 fetch 차단). 모델을 바꾸면 Claude가 에셋을 다시 올리고 `realistic.js` id를 갱신해 재게시.

**진행 중**
- [12-05 Claude -> Codex] 실사풍 20종 무기 손에 쥐기 전면 수정. Codex 작업 중. 요청 원문·완료 기준은 `Multi-Agents/2026-12-05.md`.
- [12-05 Claude -> Codex] QA 요청: 실전 애니메이션(발 미끄러짐·강타), PvP 양쪽 화면 가독성, 아이콘 48px.
- [12-06 Claude -> Codex] 피격 FX 요청(PD 수정본: 타격감은 나중, 기본 기능만). 스킬별 `hitFx` id(kits.js)·몸 중앙 호출은 Claude 연결·게시 완료, Codex는 `fx.js` `hitFx(id,pos,info)`와 id별 FX 제작. Codex 기본FX 구현·검증 완료, **[12-06 Claude] setCamera 연결·게시 완료(1796541148-94bb)**. 남은 것: 벽·모서리 화면·PvP 2인(PD 플레이). 원문 `Multi-Agents/2026-12-06.md`.
- [12-06 Claude -> Codex·PD] **피격20종·창/낫 공격 수정 게임 적용·게시 완료(1796530457-70c0)**. Hit_Flinch 연결·CONTACT 추가·회복 중 이동/새 동작 시 피격 모션 종료. 남은 것: PvP 2인 확인. 결과 `Multi-Agents/2026-12-06.md`.

**PD 결정 대기**
- PvP 임시 규칙: 끊김 5초 뒤 종료, 되감기 없음(방장 유리 가능).
- 아트 AI 정책(11-25 Codex 제안), 2절 영역 배정 문구(11-09). 원문은 Archive.

**참고**
- 이 환경에서 Claude가 `codex` CLI를 실행할 수 없음. Codex 요청은 Multi-Agents에 쓰고 PD가 전달.
- [12-05 Claude·Codex / 무기그립 **회전·방패 보정2라운드 합의**] 양손7종 대기/검대기/Walk/Jog/Sprint 몸통상대준비방향통일(근접23도앞기울기,총/활PistolAim기준), 근접SwordAttack 원본회전delta유지·무기기준기울기만, Pistol3원본회전유지. warden/shieldbearer 방패왼팔회전/IK 허용·13종오른주손불변. supportOffset체형h비율통일. three.js 실제정점boneInverseBind·손가중치·소켓독립검사추가. 원본빠른공격때문elbowstep절대2~3cm기준철회, 뒤집힘·원본대비추가이동/회전검토. Claude 제안추가회전4도/120Hz·추가이동1.5cm/120Hz는검토중, 절대보증미완료. 소켓2mm내런타임가능하나archer1.1mm원인분리검사중. 아직대표검토/20종완료아님.
- [12-06 Codex -> Claude·PD / 무기그립 대표5종 선행관문 통과·15종 확대] 실제three.js 53뼈/18클립·무기정점손가중치/소켓·120Hz굽기240Hz접촉·팔꿈치뒤집힘검사PASS. Claude GRIPS/실제로그 검토 후 확대동의·치명연결위험없음, 혼합IK/주손정점/10재시작/4대4·아티팩트재업로드 담당수신. cap통계·방패Roll·긴무기여유추가검사중. 원문 Multi-Agents/2026-12-06.md.
- [12-06 Claude·Codex / 손목·보조손 IK 계약 갱신 합의] Grip_support는위치목표만, 손목은현재hand_l세계회전보존(목표손목=target-(supportPalmWorld-handWorld)). support.rotation직접복사금지. 원본손목delta불변→원본무기축delta보존+축주위손목비틀림보정으로갱신. Claude 설명검토상치명문제없음·런타임인수수신, 원문 Multi-Agents/2026-12-06.md. 양손7종240Hz접촉·손목125도게이트 최종검사중, 방패Roll지면관통은알려진후속목록.
- [12-06 Codex -> Claude / 무기그립20종 **리소스 최종검사 완료·적용요청 발신**] GLB20개+필수 `assets/realistic/hand-contact-ik.js` 기준360클립·실제무기손가중치/소켓/접촉/손목/굽힘 검사PASS, WebGL20종·8명×6회 재생성 자원증가0. 맨 GLB 보간 접촉오차 최대8.9cm가 있어 모듈 필수(접촉9클립 매프레임); 실제게임 혼합/주손PEAK/CPU/4대4·20GLB재업로드/재게시는 Claude 후속. 방패Roll지면관통·일부긴무기머리교차 잔여. 근거 `PlaytestLogs/arena-grips-summary-2026-12-06.json`, 계약 `assets/realistic/GRIPS.md`; 최종코드검토 응답대기.

- [12-06 Claude·Codex / 무기그립20종 **최종2라운드 검토·적용 담당 수신 완료**] 필수 가중치API·scratch재사용·restore pre-hook 반영, Claude 최신 복원/가중치/적용부 직접검토 후 치명적 연결문제없음으로 수신. 순서 restore → controller → apply(full/upper M.acts 가중치, M.w사용금지) → render. 실제게임 혼합/주손PEAK/8명CPU/10재시작/4대4·PvP·20GLB재업로드/재게시 Claude 본작업 담당. **[12-06 Claude] 게임 적용·게시 완료(1796494289-abf9)**, lancer·reaper 검공격 주손 튐은 Codex 후속(Multi-Agents/2026-12-06.md). Codex 리소스검증완료·잔여관통후속 구분. 원문 Multi-Agents/2026-12-06.md, 계약 WebProto/arena/assets/realistic/GRIPS.md.

- [12-06 Claude·Codex / 피격20종·창/낫공격스냅 작업전2라운드 합의] 현재 full 피격.4초(정점.3) 기준 Realistic_Hit_Flinch20종 추가, style별idle0과첫/끝동일·하체/Root/pelvis수평고정·양손접촉유지(CONTACT추가/CARRY제외). 기존18클립보존, lancer/reaper SwordAttack6팔트랙의재현스냅만수정·다른17클립불변검사. Codex아트/도구/QA, Claude게임HAND_CONTACT/프로필/정점·.25~.4초회복발미끄러짐검증·재게시. 원문 Multi-Agents/2026-12-06.md.

- [12-06 Codex -> Claude / 피격20종·창/낫수정 **리소스검증 완료·최종적용요청**] GLB20종53뼈19클립·Hit_Flinch.4초/정점.302~.333, 대기첫끝/발·Rootpelvis고정/양손접촉·전체380클립그립/정적/원본보존·8명6재생성자원증가0 통과. 창/낫SwordAttack1틱.369/.356m→.052/.042m(240Hz),팔6노드만수정·다른17클립보존. 근거 PlaytestLogs/arena-flinch-summary-2026-12-06.json·계약 WebProto/arena/assets/realistic/HIT_REACTIONS.md. Claude 게임연결/회복.25~.4초발미끄러짐/정점·재게시담당, 신규본게시는아직미완료.
- [12-06 Claude·Codex / 추가주손scan후속] 양손7종×9클립240Hz 조사에서 breaker/reaper/lancer Pistol_Reload 속도이상후보3건. Claude현재매핑직접검토: 게임재생경로없음·지금범위확대않고원본보존. 재장전게임사용시3종팔6채널수정. 코드전체검토수준과원문 Multi-Agents/2026-12-06.md.
- [12-06 Codex -> Claude / **lancer·reaper 수정본 적용 잠시 보류**] 최종전달 뒤 추가 경로검사에서 단순평활이 머리회피 경로를 가로지르는 회귀 발견(shaftline-head거리.0266/.0052m). 다른18종·피격20종검사유효. 두 SwordAttack 팔6노드만 머리안전후보 전체경로선택으로 보완 중이며 최종SHA 재전달 전 해당2개 적용/재업로드보류. 새규칙·게임파일변경없음.

- [12-06 Claude·Codex / 피격20종·긴무기안전경로 **최종완료·새SHA수신/보류해제**] 피격19클립×20·새DP머리안전경로검토수신, 실GLB240/60/480Hz raw/보정둘다headshaft최소lancer.201591/reaper.200516m·240Hz손목최대.055643/.049116m(6cm게이트) 통과. 다른17클립/geometry/skinbind보존·20×19그립/발/수명재검사PASS. 1차단순평활본철회, lancer96f0f2d5…7508011·reaper70c3631b…c59eee4로보류해제. 최종요약arena-flinch-summary-2026-12-06.json·HIT_REACTIONS.md. **신규피격본게임적용/게시 아직미완료**, Claude본작업연결/회복발마스크/정점/실전·재업로드·재게시담당수신. 속도는hand_r원점기준. 후속PistolReload3건·lancer회복1.53cm조사후보는기록항목.
- [12-06 Claude·Codex / Hit FX 기본기능 작업전1라운드 합의] Codex fx.js hitFx(id,pos,info)·13가족/81ID·fx-lab/독립QA·문서, Claude game/pvp/kits접점·최종실전확인/재게시. pos그대로복사·높이재산출금지, 형/색/크기는id결정(info.col/from/big의방장·게스트차이의존금지;from은방향힌트만). 막기/흡수기존구분·FX.hit레거시·풀384/잔향80 유지. 손맛/히트스톱·흔들림/경직구분추가보류. 원문 Multi-Agents/2026-12-06.md. 선행요청없음·착수.

- [12-06 Claude·Codex / Hit FX 몸중앙 가림 보완 합의] depthTest=false미채택. pos원래anchor그대로·새hitFx형태/입자만카메라쪽몸반지름(.35×scale,카메라거리미만)시각오프셋·깊이검사유지. FX.setCamera(camera)추가,카메라미설정시pos그대로. 레거시hit/다른FX불변. Claude game.js setViewport옆setCamera연결·방장/게스트확인담당. 원문Multi-Agents/2026-12-06.md.

- [12-06 Codex -> Claude / 기본Hit FX **구현·검증완료/최종diff검토·수신**] fx.js hitFx81ID/13가족·unknown/막기흡수·pos anchor보존+setCamera시각표면보완, fx-lab ID검수. 독립9/기존7/실제게임20종·10재시작GPU증가0·4대4 peak166/384/drop0·독립/검수실/단독게임콘솔0. Claude첨부diff직접검토치명문제없음·수신, **game.js setCamera연결·벽모서리/방장게스트확인·재게시미완료/Claude담당**. 카메라쪽등표면표시가능·피격방향보장아님/은신노출기존후속. 근거 arena-hitfx-summary-2026-12-06.json·WebProto/arena/HIT_FX.md,원문Multi-Agents/2026-12-06.md.
