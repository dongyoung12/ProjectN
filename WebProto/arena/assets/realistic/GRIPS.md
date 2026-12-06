# 실사풍 20종 무기 그립 인수인계

2026-12-06. Codex는 GLB·Blender 원본·제작 도구와 독립 검사를 담당한다. 실제 게임 연결·애니메이션 혼합·정점 매핑·게시 갱신은 Claude 담당이다. 최종 검사 수치는 `PlaytestLogs/arena-grips-summary-2026-12-06.json`을 기준으로 한다.

## 제작 계약

- 활성 무기는 해당 손 뼈에 100% 가중치를 준다. 배낭·화살통·예비 폭탄·갑옷은 원래 몸 부착을 유지한다. 거인은 맨손 캐릭터이므로 손갑과 주먹 자세를 정리한다.
- 양손 7종: hunter, vanguard, breaker, archer, gunner, reaper, lancer. 손가락을 닫고 양팔을 길이 변경 없는 2-bone IK로 굽는다. 대기·이동의 무기 준비 방향을 몸통 기준으로 통일한다. 근접 무기는 앞쪽 약23도, 총·활은 Pistol_Aim 기준이다.
- 양손 접촉 9클립: Idle_Loop, Sword_Idle, Sword_Attack, Pistol_Aim_Neutral, Pistol_Shoot, Pistol_Reload, Walk_Loop, Jog_Fwd_Loop, Sprint_Loop. 나머지 9클립은 보조손을 풀 수 있으며 주손 무기는 유지한다. 공격·구르기·도약·피격·사망 동안 소품을 숨기지 않는다.
- 방패 2종(warden, shieldbearer)은 왼팔만 별도 보정한다. 그 외 13종의 오른쪽 주손 궤적은 그대로이며 손가락만 보정한다. 쌍수 무기는 양손에 각각 붙인다.
- 인체 높이1.85m, 뼈53개, 클립18개 이름·길이, Root/pelvis·몸통·하체는 보존한다. 양손 동작은120Hz 기본 굽기 후240Hz 접촉·손목 보정을 한다. 프레임 좌표와 FPS를 함께 바꾸어 초 단위 길이는 보존한다. 30Hz 원본 회전 키의 q/-q 부호를 연속으로 맞춰 사이 프레임의 잘못된 회전을 방지한다.
- 근접 Sword_Attack의 원본 **무기 축 방향 변화량**을 유지하고 그 축 주위의 손목 비틀림을 보정한다. 원본 대비 주손 변위·회전, 속도 정점의 초/정규화 값은 개별 report에 남긴다. Claude가 주손으로 정점을 재실측한다. 게임 판정·시전 시간·수치는 변경하지 않는다.

## 소켓 / 런타임 보조팔

`Grip_primary`는 hand_r 아래의 비관절 노드다. 방패·쌍수·활에는 손별 `Grip_shield`, `Grip_shield_handle`, `Grip_secondary`, `Grip_bow` 등이 있다. 거인은 `Grip_gauntlet_r/l`이다. 이 노드들은 skeleton의 53개 뼈에 포함되지 않는다.

양손 캐릭터의 `Grip_support`는 hand_r 자식이며 보조손이 닿을 **세계 위치**를 제공한다. `Grip_supportPalm`은 hand_l 아래의 실제 접촉점이다. **support 소켓 회전을 hand_l에 그대로 복사하지 않는다.** 실제 손목은 무기 축을 유지하면서 팔 방향에 맞게 비틀림을 골랐으므로, 믹서가 계산한 현재 hand_l 세계 회전을 유지한다. 목표 원점은 `targetWorldPosition - (supportPalmWorldPosition - handWorldPosition)`으로 계산한다. 이 식은 현재 손바닥 오프셋의 방향과 모델 scale도 보존한다. 팔꿈치 방향은 이전 프레임 굽힘 평면을 새 어깨→손 방향으로 평행 이동하고, 원본 굽힘 방향으로 서서히 돌린다.

손과 무기 축을 맞출 때 왼손의 손가락 방향이 뒤집히지 않도록 손바닥 프레임을 구성한다. 팔꿈치와 손목 비틀림의 기본 추종 속도는480도/초이며, 역꺾임 방지가 필요하면 최소 추가 보정을 허용한다. 손목 비틀림은 무기 축 주위만 바꾸므로 검·창의 축 방향과 원본 공격 방향은 보존한다. 팔 IK와 손바닥 오프셋을10회 반복해 접촉과 손목 방향을 함께 맞춘다. 보정의115도/검사의125도는 전완·손 뼈축 사이의 제작용 기준이며 해부학적 관절 각도 측정이 아니다.

런타임에서 손목 안전 보정으로 회전을 바꾸면 손바닥 오프셋도 바뀌므로 목표 손목을 다시 계산하고 접촉 오차를 재측정한다. IK는 위9개 접촉 클립에서만 적용하고, Roll·Jump·Hit·Death 등 보조손 해제를 허용한9개 클립에서는 꺼지도록 전환한다.

GLB에서 이 노드들은 선택 내보내기하며 실제 three.js가 부모 뼈와 손 기준 위치를 검사한다. 표면 정점 검사는 geometry 좌표를 `boneInverseBind * mesh.bindMatrix`로 바꾼 손 로컬 좌표로 비교한다. 메시 원본 좌표를 단순 XYZ 축 교환만 해서 비교하면 exporter의 바인드 변환을 놓칠 수 있다.

**`hand-contact-ik.js`는 양손7종의 필수 납품 구성이다.** GLB의 작성된 키에서는 접촉이 맞지만, 부모 관절을 각각 보간하면 240Hz 굽기에서도 키 사이 손 접촉이 최대 약8.9cm 벌어진다. 따라서 맨 GLB만으로 접촉이 통과했다고 해석하면 안 된다. 검사에는 보정 전·후 오차를 모두 남긴다. 실시간 모듈을 포함한 실제 게임의 혼합 검증은 Claude가 담당한다.

```js
import {applyHandContact, restoreHandContact, resetHandContact} from './assets/realistic/hand-contact-ik.js';
// 매 프레임 믹서 갱신 전
restoreHandContact(actorRoot);
controller.update(dt);
// 실제 믹서·상하체 레이어 계산 이후, renderer 이전에 매 프레임 호출
applyHandContact(actorRoot, {id: characterId, contactWeight, carryWeight, delta: dt});
// 캐릭터 교체·재시작 시 초기화. 일반 동작 변경 때는 연속성을 유지한다.
resetHandContact(actorRoot);
```

게임에서는 컨트롤러 M.acts의 full/upper 레이어 action.getEffectiveWeight()만 합산해 접촉9클립의 contactWeight와 CARRY5클립의 carryWeight를 0~1로 전달한다. M.w는 층별 최대값이라 하체 Jog가 상체 공격의 carry를 잘못 켤 수 있으므로 사용하지 않는다(Claude 2라운드 확인). contactWeight는 믹서 입력과 IK 결과의 양팔 로컬 회전 slerp, carryWeight는 클립과 몸통 준비자세의 목표 위치·손 회전·팔꿈치 힌트 보간이다. 명시 가중치가 clip보다 우선하며 clip 인자는 단일클립 QA용 fallback이다. 완전 접촉 상태에서는 오차 임계값 없이 항상 보정하고, contactWeight가0일 때만 연속성 상태를 초기화한다. 일반 클립 이름 전환은 초기화하지 않는다. **restoreHandContact는 다음 믹서 계산 전에 필수 호출**한다. Three PropertyMixer는 값이 같은 애니메이션 채널의 쓰기를 생략할 수 있으므로 이전 프레임 IK 결과를 원래 입력으로 되돌린다. reset은 이 복원도 수행한다. 혼합 가중치에서의 접촉·전환·주손 정점은 Claude가 실제 게임에서 검증한다. 손목 기준은 보정115도·검사125도이며, support.rotation을 직접 복사하지 않는다. 모듈은 양팔 upperarm/lowerarm/hand의 회전만 바꾸며 관절 길이·Root·몸통·골반·하체·판정·타이밍을 바꾸지 않는다. GPU 자원을 만들지 않는다. 임시 Vector3/Quaternion/Matrix4는 scratch 풀에서 재사용한다. 렌더링 수명 통과가 8명 CPU 예산 통과를 뜻하지 않으며 Claude가 프로파일링한다.

양손7종에는 `spine_03` 아래 `Grip_carry_r/l_Wrist`, `X`, `Y`, `Elbow` 총8개 비관절 노드가 추가된다. 위치3점으로 손 방향을 복원하므로 Blender/glTF의 뼈·빈노드 축 차이를 피한다. 대기·이동5클립은 이 몸통 기준 준비자세를 사용하고 공격3종·검공격은 해당 클립 궤적을 사용한다. 캐릭터 전체 회전·이동·균일 scale 아래에서도 세계 위치로 풀며, 기존 skeleton의53뼈 수는 유지한다.

## 재생성 / 검사

`Tools/RealisticCharacters/build-grips-batch.py <id...>`를 Blender 내장 Python으로 실행한다. 기본 생성 → 양손240Hz 보정 → 이동준비자세 안정화 → 창/낫 머리 여유 보정 → carry 노드 내보내기 → 독립 재임포트 순서다. 동시 프로세스는2개로 제한한다. Blender 원본은 `.utmp/RealisticCharacters/<id>.blend`에 저장한다. 같은 캐릭터의 두 배치를 동시에 실행하지 않는다.

`verify-grips.py -- --id <id>`는 공장 초기 상태의 별도 Blender에서 전달 GLB를 다시 읽고 실제 무기 표면 정점·손 가중치·소켓·18개 클립을 굽기 FPS의2배로 검사한다. `grip-qa.html?auto`는 같은 검사를 실제 three.js로 수행한다. `validate.mjs`는 GLB 구조·유한값·정규화·53뼈·18클립·공식 출처를 검사하고 manifest SHA를 갱신한다.

`inspect-grips.py`는 원본의 무기와 몸통 표면 BVH를 18클립×5포즈에서 비교한다. 손·팔을 제외한 표면 삼각형 교차 개수는 조사용이며 관통 깊이나 완전한 충돌 검사가 아니다. 개별 report의 몸통 타원체 근사와 실제 렌더를 함께 본다.

## 남는 제약

Pistol 계열은 전용 활시위 당기기·폭탄 던지기 클립을 대신한다. 활은 왼손 장궁, 오른손 화살과 V자 시위를 연결했지만 실제 발사 이벤트로 화살을 분리하지 않는다. 전용 방패 막기·방향별 이동 동작, 극단 자세의 의상 관통·발 접지는 별도 후속 검토다. 방패 Roll의 지면 관통(원본 조사 약18.5cm)은 알려진 잔여 항목이며, 실제 표면 충돌 전체 승인은 하지 않았다. 이번 수정은 완성된 출시 아트나 전체 전투 QA 승인을 의미하지 않는다.

게시본은 Claude가 아티팩트 에셋을 다시 업로드하고 `realistic.js`의 `/_blob/` id를 갱신한다. 외부 CDN으로 단순 교체하면 게시 환경의 fetch 차단 문제가 다시 생길 수 있다. Codex는 게임 파일·커밋·푸시·게시를 수행하지 않는다.

## 최종 전달 상태

2026-12-06 Claude가 최신 모듈 복원·가중치·적용부를 직접 확인하고 필수 수정 반영·남은 치명적 연결 오류 없음으로 판정했다. 전체 코드/외형/실전 검증 승인을 뜻하지 않는다. pre-hook → 컨트롤러 → 레이어별 가중치 post-hook 연결, 혼합·주손정점·8명CPU/재시작10회/4대4/PvP, GLB20개 재업로드와 재게시를 본 작업 세션에서 담당하기로 수신했다. 현재 게시본 교체는 미완료다. 원문은 Multi-Agents/2026-12-06.md.

## 후속 피격 클립 추가

12-06 최신 납품은53뼈·19클립이며 Hit_Flinch를 CONTACT에 추가하고 CARRY에서 제외한다. 신규 피격/공격수정의 최신 근거는 HIT_REACTIONS.md와 arena-flinch-summary-2026-12-06.json이다. 앞의18클립·9접촉클립 수치는 이전 무기 그립 마감 기록이다.
