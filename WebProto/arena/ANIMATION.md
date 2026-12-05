# 모델·애니메이션 퀄업 — 연결 인수인계

## 상태와 담당

- PD 요청: “모델링 애니메이션 블렌딩 및 보강할수있는형태로 더 멋있게바꿔주세요”.
- **PD 선택: 실제 적용은 Claude에게 맡김.** Codex는 모델/게임 연결부를 수정하지 않는다.
- Codex: 검증할 수 있는 시각 모듈·데이터·비교실·연결 지침 준비. Claude: `model.js` 적용, 실제 전투/네트워크 회귀, 게시.
- Claude가 적용 담당 수신 및 준비 모듈 구현 검토를 완료했다. 지적한 가산 피격의 빈 채널 보완 제거, 잘못된 소품 생략/기록은 Codex 모듈에 반영했다.
- `model.js`와 `game.js`는 Codex 작업 전 스냅샷과 비교하며 기존 접점을 유지한다. 시전 시간·피해·판정·물리 이동·키/피격 반경은 변경 대상이 아니다.

## 준비한 모듈

| 파일 | 역할 |
|---|---|
| `animation-profiles.js` | 기존 ACT/PEAK/HOLD 그대로 유지, 스타일/캐릭터별 클립·레이어·블렌드·재질·소켓 설정 |
| `animation-controller.js` | 상하체 레이어, 방향 연속 가중치, 정규화 위상, 걷기/달리기 전환, 타이밍 동기, 연속 재시전 2슬롯, 상체 가산 피격 |
| `model-presentation.js` | 소유 재질의 장비/몸 표면 보정, 외부 모델 등록, 캐릭터 외형 교체, 소켓·정적 소품 탈부착/자원 정리 |
| `animation-lab.html` | 이전/개선안 나란히 비교, 앞·뒤 시점, 8방향/사격/시전/근접/강타/회피/상태, 자동 검사 |
| `qa/legacy-animation.js` | 테스트 전용 이전 엔진. 게임/게시 번들에서 import 금지 |

현 KayKit 원본 모델과 텍스처를 활용한다. 새 전용 모델을 조형하거나 새 애니메이션 팩을 받은 작업은 아니다. 모델·동작 보강을 덧붙일 수 있도록 연결점을 제공한다.

## Claude 적용 절차

1. `model.js`에서 다음을 import한다.

```js
import { createAnimationController } from './animation-controller.js';
import {
  resolveCharacterVisual, resolveVisualSource,
  enhanceModelPresentation, disposeModelPresentation,
} from './model-presentation.js';
```

2. `makeModel`의 외형/소스 선택만 다음처럼 바꾼다. 기존 CDN/로컬 로더와 `SRC` 수명은 그대로 유지한다.

```js
const L = resolveCharacterVisual(kit.id, LOOK[kit.id] || LOOK.vanguard);
const src = resolveVisualSource(L.file, SRC);
```

3. 기존 `makeModel`의 반환 객체를 `const M = { ... }`로 보관하고, 반환 직전에 연결한다. 기존 obj/root 계층·크기 정규화·mats·clips·mixer·style 필드는 유지한다.

```js
const profile = enhanceModelPresentation(M, kit, L, SRC);
M.controller = createAnimationController(M, profile);
return M;
```

4. `animateModel(M, P, dt)`는 `M.controller.update(P, dt)`를 호출하게 한다. 기존 ACT/PEAK/HOLD 데이터는 새 프로필로 옮겼으므로 엔진의 중복 테이블/이전 action 헬퍼는 정리할 수 있다. `__clipPeaks`용 **원본 `M.clips`는 그대로** 둔다.

5. `disposeModel` 시작에 `disposeModelPresentation(M)` 호출. 기존 `mixer.stopAllAction/uncacheRoot`, skeleton과 `M.mats` 정리는 유지한다. 공유 클립은 `uncacheClip`하지 않는다. 원본과 공유하는 geometry/텍스처도 dispose하지 않는다.

6. 실제 `game.js`의 `animateModel` 입력, 기존 root lean, PvP 스냅샷은 바꾸지 않아도 기본 연결이 된다. `P.act.id`는 선택 필드로 지원한다. 네트워크 재시전 구분을 강화하려면 향후 Claude가 시전 순번을 직렬화하는 것이 바람직하다.

## 보강 예시

프로필에서 캐릭터별 기존 호환 클립을 고를 수 있다. **원본 리그와 호환되는 클립만** 사용하고 바뀐 클립 정점은 재측정한다.

```js
// CHARACTER_PROFILES의 해당 캐릭터 항목에 설정.
{
  clips: { shoot: ['Spellcast_Shoot', 'Throw'] },
  // 새 클립을 쓰면 실측한 정점을 기록. cast 시간은 여기서 바꾸지 않는다.
  peaks: { Spellcast_Shoot: 0.3 },
}
```

로더로 받은 GLTF를 보강 모델로 등록하고 기존 캐릭터의 외형만 바꿀 수 있다.

```js
import { registerVisualAsset, registerCharacterVisual } from './model-presentation.js';
registerVisualAsset('my-compatible-model', loadedGltf);
registerCharacterVisual('hunter', {
  file: 'my-compatible-model', style: 'r1', show: ['1H_Crossbow'],
});
// 이후 makeModel 호출부터 적용. 리그/클립 호환성, 키 1.85m 정규화 확인.
```

소품은 `mountModelAttachment(M, { id, source, socket, position, rotation, scale }, SRC)`로 붙인다. 기본 소켓은 rightHand/leftHand/back/head. 정적 메시만 지원하며 리깅된 장비는 별도 리타게팅이 필요하다. 기본은 geometry 공유, 재질 복제다. 직접 만든 소품의 독립 geometry까지 모듈이 소유해야 하면 `ownGeometry: true`를 설정한다. 탈착 시 원본 에셋은 유지하고 복제 자원만 정리한다.

프로필의 소품이 잘못됐으면 기본 모델은 유지하고 `M.presentation.failedAttachments`에 기록한다. 같은 실패 경고는 중복 출력하지 않는다. 직접 `mountModelAttachment`를 호출하는 도구는 예외를 받아 사용자에게 오류를 표시할 수 있다.

## 시간·레이어 계약

- `act {kind,t,cast}`와 미리보기/회피 `act {kind,u,hit}` 둘 다 지원, 누락 입력 기본값/유한값 방어.
- 기존 PEAK 값은 그대로다. `t === cast`에 수동 클립 시간이 해당 정점과 일치한다.
- 이동 사격·시전·투척·조준은 상체/하체 분리. 근접 swing/thrust/punch/roar/block은 발동 후 회복 구간부터 하체 이동 복귀.
- slam/spin/spin1/leap/dash/roll/stomp는 전신 정책. 원래 게임 root lean 위에 별도 기울기나 루트 흔들림을 넣지 않는다.
- 이동 클립은 정규화 위상 공유. 전후좌우 가중치를 연속 계산하고, 전진은 걷기/달리기도 섞는다.
- 상체/하체/전신의 정상 가중치 합은 뼈 채널별 1이 되도록 보완·정규화. 피격 가산은 상체의 원본 트랙만 사용하며 빈 채널을 채우지 않는다. 발동 정점 근처에는 억제.
- 원본 클립은 불변. root의 수평 드리프트만 파생 클립에서 고정하고 Y와 hips의 국소 체중 이동은 보존한다. 물리 이동은 여전히 게임 코어 담당이다.
- 동일 동작의 수동 커서가 0.1초 넘게 감소하거나 kind/id가 바뀌면 새 슬롯으로 넘긴다. 0.1초 이하 스냅샷 보정은 재시전으로 취급하지 않는다. **0.1초보다 큰 보정과 실제 재시전은 순번 없이는 완전히 구별할 수 없다.**

## 검증과 남은 것

비교실: `http://localhost:5173/arena/animation-lab.html`

- 20종 × 7상태 × 120프레임(사망·공중 포함) 가중치/뼈 유한값, 이동 사격 하체 이동, cast 정점, 작은 역행/재시전 구분, 누락 입력·미리보기·원본 불변, 소켓/탈부착/소유권, 잘못된 소품 생략, 20종 렌더/정리 반복 Texture·Geometry 증가 0 자동 검사.
- 통과는 모듈 단독 검사다. **현재 실제 게임은 기존 엔진이며 적용 완료를 뜻하지 않는다.**
- Claude 적용 후: `__test`, `__coneCheck`, `__animCheck`, 원본 `__clipPeaks` 대조, 실제 전투에서 발 미끄러짐/회복/강타 가독성, 재시작10회 Texture/Geometry, PvP 두 창 100/200ms에서 작은 시간 보정·재시전 확인.
- CPU 비용은 Claude가 실제 4대4에서 이전 엔진과 비교해 측정한다(검토 제안 기준 +1ms/프레임 이내). 초과하면 빈 채널 보완을 같은 층에서 실제로 사용하는 채널의 합집합으로 축소하고 정규화 검사를 다시 수행한다. 단독 기능 검사 통과로 프레임 성능을 보장하지 않는다.
- 발 고정 IK는 구현하지 않았다. 모델마다 다른 발 디딤은 프로필 phaseOffsets와 cadence로 보정하고 실제 이동에서 확인한다.
- 새 외부 모델/애니메이션을 받을 때는 기존 출처/라이선스·PD 다운로드 승인 절차를 따른다.
