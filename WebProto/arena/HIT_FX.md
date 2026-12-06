# 기본 Hit FX — 2026-12-06

PD가 축소한 기본 기능 범위다. 공격 스킬이 고른 ID를 맞는 순간 대상 몸 중앙에 표시한다. 경직·취소 구분, 히트스톱·화면 흔들림 등 타격감 개선은 이번에 추가하지 않았다.

## 구현과 ID

`fx.js`의 `hitFx(id, pos, info)`는 kits.js 피해 op에서 수집한80개 ID와 game.js의 `engineer.mech`를 포함한81개를 처리한다. 정확한 대응은 같은 파일의 `HIT_FX_PROFILES`와 독립 검사 JSON의 results에 있다. kits.js 배정은 바꾸지 않았다. ID가 없거나 미등록이면 공용 FX로 처리한다.

| 공용 형태 | 예시 |
|---|---|
| cut | 검·도끼·쌍단검·낫의 짧은 베기 |
| pierce | 볼트·화살·저격·창 찌르기 |
| impact | 박치기·주먹·방패·기계 주먹 |
| chain | 사슬 명중·덫 |
| blast | 포격·폭탄 |
| fire / frost | 불·얼음 태세 스킬 |
| electric | 포탑·전기 사슬 |
| gravity | 중력 스킬 |
| soul | 영혼 표식·공포 |
| arcane | 마법 구체·공격용 치유탄, 치유 십자 표시 없음 |
| stone | 바위·지맥 |
| wind | 회오리·회전 충격 |

13개 형태를 재사용하는 기본 시안이며81개의 서로 다른 고유 연출을 만들었다는 뜻은 아니다. 새 외부 이미지·텍스처·다운로드 에셋은 없다.

## 호출·카메라 계약

```js
// Claude: game.js의 기존 setViewport 호출 옆에 연결
FX.setCamera(camera);
// 이미 연결된 호출
FX.hitFx(id, pos, {target, amount, col, big, from, absorbed, blocked});
```

- `pos`는 평범한{x,y,z}. 생성 anchor에 그대로 복사하고 높이·대상 중심을 다시 계산하지 않는다. 입력 객체/target/스킬·피해·판정을 수정하지 않는다. 생성 후 대상을 따라 움직이지 않는다.
- 몸 중앙에 작은 메시를 그대로 두면 몸통 속에 가려진다. Claude 검토에 따라 **깊이 검사를 유지**하고 새 Hit FX의 표시 형태·입자만 카메라 방향으로 최대`0.35×(target.scaleNow ?? target.scale ??1)` 이동한다. 카메라 거리 절반 이하로 제한한다. anchor는 원래pos에 남고, 화면상 같은 중심 ray를 사용한다. 카메라가 없으면pos그대로 그린다. 기존FX.hit와다른FX는이표면오프셋을쓰지않는다.
- 일반 명중의 형태·색·크기는 ID로 정한다. 방장/게스트에서 값이 다른 info.col/big/amount로 모양을 고르지 않는다. from은 방향 힌트다. 양쪽 카메라 표면 오프셋은 각자 계산한다.
- `amount>0`인 호출만 표시한다. 잘못된/유한하지 않은 위치는 생성하지 않는다. 막기·흡수는 기존처럼 금색 호·하늘색 파문이고, 둘 다면 기존 우선순위대로 흡수 표시를 쓴다.
- 기존`hit(t,...)` 호출과 높이 계산은 보존했다. DOT·반격 분기의 새 호출 여부나 은신 규칙을 바꾸지 않았다.
- 입자 기본384·잔향80·명중 우선순위2 유지. 모든 새형태 수명0.16초, 입자/재질 정리는 기존FX수명에 포함된다.

## 검수와 결과

`node Tools/ArenaFx/serve.mjs 8101` 후 `fx-lab.html`의 **스킬별 피격**에서81ID/미등록/일반·막기·흡수·양쪽 백뷰를 확인한다. **피격13형태**는 묶음 비교다. **계속 재생/일시정지**와 **지금 표시**로 정지 장면도 볼 수 있다.

- `hitfx-qa.html?auto`: 독립9검사PASS. 81ID 실제 생성·원래중심/카메라표면offset·입력불변·동일ID의방장/게스트형색크기·unknown/prototype키fallback·막기흡수·레거시hit·384포화/80잔향우선순위·자연소멸·10×81재생성GPU증가0·disposeGPU0. `PlaytestLogs/arena-hitfx-2026-12-06.json`.
- 기존`fx-lab`7검사PASS(투사체14/20종area·zone/상태/예고/포화/100회정리).
- 실제게임20종`__test`호출과10재시작PASS,Texture/Geometry/Program증가0·정리후pool node1. `PlaytestLogs/arena-hitfx-combat-2026-12-06.json`. 이 테스트는 함수호출 경로 검사이며, 렌더 없이 simulation을 빠르게 진행하는`__test`의몸중앙로그를실전위치정확도승인으로쓰지않는다.
- 4대4실시간12초관찰: peak166/384·drop0·새hitFx157호출모두등록ID, 오류0. 관찰기기의 median8.5ms/p95 16.9ms이며일반적인프레임보장은아니다. `arena-hitfx-live-2026-12-06.json`.
- 독립검사·검수실·단독게임 console error/warn0. iframe 도구 관찰 때 기존MutationObserver 오류1회가보였지만게임오류수집/단독게임에서는재현되지않았다.

## 실제 게임 후속 — Claude

Codex는 game.js/pvp.js/kits.js를 수정하지 않았다. 이들은 이미 ID/몸중앙 호출을 전달한다. **새 setCamera 연결은 아직 게임에 없으며** 실제게임검사에서는 cameraConfigured=false였다. 카메라표면보완은검수실/독립검사에서확인했다. Claude가한줄연결후내피격/내타격·벽과모서리근처·방장/게스트를확인하고새fx.js와게임호출부를재게시한다. 화면오프셋의모든벽·가림관계나실제2인PvP를승인한것은아니다.

은신 대상 피격 노출은 기존동작이며PD확인후속이다. 새FX기능의 최종손맛·난전가독성은PD플레이검증대상이다. 커밋·푸시·Codex게시는없다.

## 최종 검토·수신

Claude가 첨부한fx.js diff를실제로읽고81매핑/ID결정/원점·표면offset/legacy/단일이벤트/dispose를검토한뒤치명적문제없음·납품수신으로회신했다. game.js setCamera추가·실전/방장게스트/벽모서리확인·재게시를본작업세션에서담당한다. 아직새카메라연결/게시완료로보고하지않는다.

카메라방향표면보완은앞에서맞아도백뷰에서등쪽표면에표시될수있다. 맞은사실을표시하는기본기능이며피격방향안내는보장하지않는다(Claude검토·PD실전후속). 카메라행렬은호출시점직전프레임값일수있다.
