# 정면 피격20종·창/낫 공격 수정 인수인계

2026-12-06. PD의 Claude 요청 진행 지시에 따른 Codex 아트·도구·QA 납품이다. 최신 근거는 `PlaytestLogs/arena-flinch-summary-2026-12-06.json`이며 실제 게임 연결·검증·재게시 담당은 Claude다.

## 피격 클립

- 모든 GLB에 `Realistic_Hit_Flinch`를 추가했다. 각53뼈·19클립. 길이0.4초, 전달 GLB의 최대 반동 시점은 정규화0.302~0.333이다. 기존 공식 UAL18클립에 더해 직접 작성한 ProjectN 피격 클립이다.
- style가2h/1h/dual이면 Sword_Idle, 그 외 Idle_Loop의0프레임을 첫·끝 자세로 쓴다. 기존 하체·발·Root/pelvis 자세를 고정한다. 수평 이동·밀림을 새로 넣지 않는다.
- 중장은 작은 가슴·어깨 반동, 경장은 더 큰 젖힘과 비틀림, 마법 계열은 장비를 몸 쪽으로 당기는 자세다. 캐릭터별 진폭·좌우 비대칭·팔 준비 자세가 다르다. 개별 수치는 report의 authoredClips와 원본 제작 코드 PLAN에 기록한다. 모두 하나의 규칙으로 감쇠 회복하는 아트 초벌이며20개의 전용 모션 캡처를 제작한 것은 아니다.
- 무기와 방패는 기존 손 가중치를 유지하고 숨기지 않는다. 양손7종은 새 클립에서도 접촉한다. hand-contact-ik.js의 CONTACT에 Hit_Flinch를 추가하고 CARRY에서는 제외했다.
- 원래18개 동작 보존을 위해 전역FPS는 바꾸지 않았다. 비양손13종은GLB30Hz, 양손7종은240Hz다. Blender의 새 피격 키는 최소120Hz로 작성하지만 최종 내보내기 샘플 수와 혼동하지 않는다.

## 게임 연결 계약 — Claude

현재 game.js의 hitAct는0.4초 full 경로다. 이 동안 P.hit=0이므로 기존 reaction의 가산0.24 경로와 다르다. 협의1라운드의 가산 경로 설명은 현재 파일 확인 후2라운드에서 정정했다.

1. model.js의 HAND_CONTACT에 Hit_Flinch를 추가한다. HAND_CARRY에는 추가하지 않는다. full/upper 비가산 scheduled action의 가중치 합산과 restore → controller → apply → render 순서는 유지한다.
2. realistic.js의 clips.hit을 Hit_Flinch로 바꾸고 최대 반동 시점의 실제 게임 정점을 확인한다. 기존 Hit_Chest reaction과다른18클립 이름·시전시간·판정 수치는 유지한다.
3. 경직0.25초 이후부터 모션 끝0.4초까지 이동이 재개될 수 있으므로 회복 구간 하체 마스크·발 미끄러짐을 검증한다. 이 게임 연결은 Codex가 수정하지 않았다.
4. 4대4·PvP·재시작·성능 검증 후 GLB20개를 아티팩트 /_blob/에 다시 올리고 realistic.js ID를 갱신해 재게시한다.

## 공격 손 튐 수정

lancer와reaper의 Sword_Attack에서 팔6개 노드만 수정했다. 240Hz에서 손이 한 번에 약36~37cm 이동하던 경로를 머리에 안전하고 팔이 닿는 후보들로 나누고, 전체 프레임의 이동량을 함께 고려하는 경로 선택(DP)과 길이 불변 IK를 적용했다. 무기 축 방향·클립 길이·몸통/하체 채널은 유지했다. 실제 GLB raw와필수모듈 양쪽에서 최대1틱 이동은 lancer 약5.56cm, reaper 약4.91cm로, Claude와 갱신 합의한6cm 이하 기준을 통과했다. 미수정 비교군 vanguard5.37cm/breaker5.44cm와비슷한 수준이다. 60Hz에서는각14.0/15.1cm다. 실제GLB240/60/480Hz raw·모듈 모두에서 머리중점과무기축 선분 연장선의거리최솟값은 lancer.20159m/reaper.20052m로.195m게이트를통과했다. 이는모든무기표면·날·후드의충돌승인이나모든공격고속이동제거를뜻하지않는다.

기존 굽기에서 손 목표가 불연속이라는 점은 네이티브와GLB에서 확정됐다. 구형 reach projection의 먼 frontmost fallback과 머리 회피 후보 전환은 기여 원인으로 의심되지만 단계별 단일 원인까지 확정하지 않았다. 다른17클립은바이트 동일하다. 변경된 공격의 손가락 자식 상수 트랙은 재내보내기 분해연산에 따른1e-6 미만 수치 오차를 허용하며 네이티브 곡선은 동일하다. 메시와skin bind는20종 모두 동일하다.

## 재현 / 검증

- 원본백업: `.utmp/RealisticCharacters/flinch-baseline/`. native baseline과 GLB·report를 보존한다.
- 기존 제작 파이프라인으로18클립 모델을 만든 뒤 lancer/reaper에 `smooth-attack-snaps.py`, 이어 Blender 내장 Python으로 `build-flinch-batch.py <id...>`를 실행한다. 같은 id를 동시에 수정하지 않는다. batch는2프로세스 제한이다.
- `node Tools/RealisticCharacters/validate.mjs`, `verify-animation-revision.mjs`로 실제 파일의 구조·유한값·가중치·원본 보존과SHA를 검사한다.
- `flinch-qa.html?auto`: 실제GLB를240Hz로 읽어첫끝대기일치/발/Rootpelvis고정/반동정점/접촉, 공격240/60Hz raw·IK, 양손7종×접촉9클립 튐 후보를 측정한다.
- `grip-qa.html?auto`: 20종×19클립의손 가중치·소켓·키/사이프레임 접촉·손목·팔꿈치·가중치API 검사.
- `realistic-lab.html`: 동작구간 슬라이더로실제피격자세를 확인한다. 전체검사는20종×공격·피격5동작×12포즈 및8명×6회 자원재생성을검사한다. 로그를 `arena-flinch-webgl-2026-12-06.json`으로 저장한 뒤 `summarize-flinch.mjs`로 모든검사SHA일치를확인한다.
- `render-flinch.py`: 대표4종의대기/정점/회복/끝 앞·뒤 비교 PNG. `previews/<id>-flinch-front/back.png`. 렌더는native이며실제GLB독립검사와구분한다.

## 제한·후속

7종×9클립 주손 경로의 추가 조사에서 breaker/reaper/lancer Pistol_Reload에 이웃 속도 대비5배 이상 후보가 남았다. 원래18클립 보존 계약에 따라 해당3클립은 바꾸지 않았다. Claude가 realistic.js/model.js 매핑을 직접 확인해 현재 Pistol_Reload 게임 재생 경로가 없다고 판정했다. 이번 범위는 넓히지 않고, 재장전을 게임에서 쓰게 될 때3종의 팔6채널을 수정하기로 후속 기록한다. 이 조사 조건은 오류 확정 판정이 아니며 전체 동작 연속성 승인을 뜻하지 않는다.

기존 방패Roll 지면 관통·긴 무기 일부 머리 교차, 전용 활/폭탄 동작, 극단 의상 관통은 별도 후속이다. 출시 아트·전투 재미·모든 표면 충돌 승인은 하지 않았다. Codex는 게임 파일·커밋·푸시·게시를 수행하지 않는다.

## 보완 이력과 조사 해석

1차 단순 평활본은 안전한 두 점의 평균 경로가 머리 회피 영역을 가로지르는 회귀를 뒤늦게 발견해 철회했다. 해당2모델 적용을 보류하도록 Claude에게 즉시 통지했다. 최종본은 DP 안전 후보 경로로 대체하고 실제GLB240/60/480Hz에서 raw·보정 후 모두 머리축 여유를 다시 검사했다. 최신 SHA와 검사요약이 최종본 기준이다.

추가 속도 조사 후보는 재장전3건 외에 lancer Sword_Attack 회복1.229초의1.53cm 이동(이웃중앙값대비5.08배)도 있다. 절대 이동량과 머리 여유 게이트는 통과하며, 이 휴리스틱 후보는 최종 검토 때 Claude에게 별도 전달했다.

## 최종 수신·재생성 주의

Claude가 첨부한 피격 제작 코드와 최종 DP 경로 코드를 각각 직접 검토하고 치명적 연결 문제 없음으로 판정했다(검토하지 않은 의존 함수·전체 실전 승인과 구분). 1차 단순 평활본은 철회했고, 새SHA로 보류 해제를 확인했다. 신규 피격/공격본은 아직 게임 적용·게시 완료로 보고하지 않는다.

속도·분포·정점 참조 위치는 모두 hand_r 뼈 원점(손목)이다. 원래 요청도 hand_r 기준이다. Grip_primary 소켓 위치로 별도 속도 검사를 했다고 해석하면 안 된다. 머리 여유는 Grip_primary와무기축 직선 기준의 별도 측정이다.

`smooth-attack-snaps.py`는 수정이 끝난 같은파일에 반복 실행하는 도구가 아니다(assert spikes). 기존 제작의 보정 전 원본 또는 `.utmp/RealisticCharacters/flinch-baseline/<id>.blend`에서 시작한다. 이 도구는수정native를표준`.utmp/RealisticCharacters/<id>.blend`로저장하므로 이후그파일에 `add-hit-flinch.py`를적용해19클립을다시더한다. 최종20SHA원본보존검사·독립검사를다시돌린다.

Claude는런타임키 Hit_Flinch 연결, 회복.25~.4초 하체마스크/발접지, 실전주손정점,4대4/PvP/10재시작,20GLB재업로드·재게시에대한본작업담당을수신했다. 후속재장전3건과창술사회복1.53cm휴리스틱후보는알려진기록항목이다.
