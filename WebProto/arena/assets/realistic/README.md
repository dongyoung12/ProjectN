# 실사풍 캐릭터 모델 초벌

**12-06 최신 후속:** 캐릭터별 정면 피격20종(Realistic_Hit_Flinch)과 창/낫 공격 손 튐 수정본이다. 각53뼈·19클립, 실제GLB/필수모듈/정적·원본보존·자원수명 검사20종 통과. 새 연결 계약·남은 제약·검사 경로는 [HIT_REACTIONS.md](./HIT_REACTIONS.md)를 먼저 읽는다. 이번 피격/공격 수정본의 게임 적용·재게시는 Claude 후속이며 이전 무기 그립20종 게시와 구분한다.

2026-12-05 PD 요청: 기존 20종 전투 콘셉트에 맞춰 Blender 제작 또는 무료 에셋을 활용한 다양한 실사풍 캐릭터를 준비한다.

2026-12-06 현재 **실사풍20종 무기 손 그립 수정 납품물**이다. 이전 실사풍20종은 Claude가 게임 기본 모델로 적용·게시했다. 이번 수정 GLB20개와 필수 `hand-contact-ik.js`의 실제 게임 연결·재업로드·재게시도 Claude 담당이다. 최신 계약과 제한은 [GRIPS.md](./GRIPS.md), 검사 결과는 `PlaytestLogs/arena-grips-summary-2026-12-06.json`을 기준으로 한다. 최종 출시 아트·전체 전투 QA 승인은 별도다.

## 검토

프로젝트 루트에서 `node Tools/RealisticCharacters/serve.mjs`를 실행하고 <http://127.0.0.1:8078/realistic-lab.html>을 연다. 정면·백뷰·18개 동작·8명 표시와 독립 자원 수명 검사를 제공한다. three.js 0.170.0은 기존 프로토와 같은 jsDelivr 주소를 사용한다.

각 캐릭터의 GLB, `*-report.json`, 앞·뒤 렌더는 이 폴더와 `previews/`에 있다. `manifest.json`은 실제 파일 용량·삼각형·재질·뼈·클립과 미검증 사항을 담는다. 수정 가능한 `.blend` 원본은 프로젝트의 `.utmp/RealisticCharacters/<id>.blend`에 보관한다. 재생성 도구·20종 외형 정의·선택한 다운로드 목록은 `Tools/RealisticCharacters/`에 있다. Unity `Assets` 밖에서 준비했으므로 Unity 임포트/.meta 생성은 하지 않았다.

몸의 성별·연령·근육·체지방 형태, 헤어, 의상 계열, 무기·등 장비를 조합했다. 색상은 보조 구분이다. 로브는 긴 치마와 다리의 교차를 줄이기 위해 무릎 위 전투 코트로 가공했다. 장총·장궁·사슬·대검·큰 방패·포신·공구 배낭·낫·지팡이·등 고리·판석 등으로 백뷰 차이를 만든다. 구체적 외형 배정은 검토 중인 아트 초안이며, 새 게임플레이 규칙을 확정한 것이 아니다.

## 원본과 사용 권한

| 사용 부분 | 제작자 / 원본 | 라이선스·가공 |
|---|---|---|
| 인체, 변형 타깃, game_engine 리그, 피부·눈·눈썹·헤어 | MakeHuman Community / [MPFB v2.0.18](https://github.com/makehumancommunity/mpfb2/tree/v2.0.18), [시스템 에셋 목록](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) | 기본 데이터 CC0. 체형 조정, 복장 아래 가려진 피부 제거, 피부·눈 JPEG 변환, 최대 2K 텍스처, 리깅·가중치 정규화 |
| 바이킹 튜닉·바지·부츠 | RehmanPolanski / [suits02 CC0 목록](https://static.makehumancommunity.org/assets/assetpacks/suits02.html) | CC0. 인체에 맞춤, 색·천/가죽 PBR 교체, 메시 단순화 |
| 수도사 로브·후드 | Donitz / 같은 suits02 목록 | CC0. 로브를 짧은 전투 코트로 자르고 여유를 추가, PBR 교체 |
| Guardian 갑옷 부품 (초기 검토만, 최종 GLB 제외) | MatCreator / 같은 suits02 목록 | CC0. 겹침·변형 문제가 커서 최종 모델에는 사용하지 않음. 실제 갑옷은 직접 만든 흉갑·완갑·어깨갑·정강이 갑옷으로 교체 |
| Corinthian 투구 | grinsegold / [hats02 CC0 목록](https://static.makehumancommunity.org/assets/assetpacks/hats02.html) | CC0. 맞춤·재질 교체 |
| Templar 투구 | javherre / 같은 hats02 목록 | CC0. 맞춤·재질 교체 |
| 18개 동작의 원본 | Quaternius / [공식 Universal Animation Library](https://quaternius.itch.io/universal-animation-library), 무료 Standard, upload `17958403` | 공식 ZIP에 동봉된 `License.txt`가 CC0 1.0. MPFB 리그로 다시 굽기, 물리 이동과 중복하지 않도록 루트 이동 제거·골반 수평 범위 제한 |
| 무기·망토·흉갑·어깨갑·사슬·장비와 표면 텍스처 | ProjectN용 Codex Blender 제작 | 외부 게임 리소스 추출 없음. 원본 모델링 코드와 결정적인 천·가죽·금속 PBR 맵 생성 코드를 제공 |

MPFB **코드는 GPL 제작 도구**이며, 모델에 도구 코드를 넣지 않는다. 기본 출력 데이터의 CC0와 도구 코드의 GPL을 구분한다. 근거는 [MPFB 공식 라이선스](https://github.com/makehumancommunity/mpfb2/blob/v2.0.18/LICENSE.md)와 [출력물 안내](https://static.makehumancommunity.org/mpfb/faq/can_i_sell_models.html)다. 모든 커뮤니티 팩이 같은 라이선스라는 가정은 하지 않았다. 사용한 개별 항목이 CC0 목록에 있는 것만 선택했다. 다른 IP의 이름을 사용한 의상은 사용하지 않았다. 생성형 AI 피부·모델은 사용하지 않았다.

최초 시험의 공개 미러 UAL은 이전 리그 형식이라 현행 공식판과 파일이 같지 않았다. **최종 파일은 공식 무료 Standard GLB로 다시 생성**했다. 예전 미러는 `.utmp` 연구 자료일 뿐 배포 입력이 아니다. 공식 ZIP SHA256: `cc73fc4e495b82958207316596317a3f40b9fa38065bde1027937452da537724`. 실제 입력 GLB SHA256: `69591853d817488edaa8fd9bf8fc1d821eaeaf789f8627b3cd23b41c4ed67997`. 원문 라이선스와 다운로드 기록은 `licenses/`에 보존한다.

## 실제 게임 연결 전 조건

1. **전투 코드 미수정.** `model.js`, `game.js`, 기존 `animation-profiles.js`와 `animation-controller.js`는 이번 작업에서 수정하지 않는다. Claude가 로더·리그별 프로필을 연결하고 검증한다.
2. **재질 보존.** 피부까지 `L.tint`를 곱하거나 합친 메시 이름으로 장비 여부를 판단하면 실사 피부·금속이 망가진다. 실사 모델은 기존 일괄 tint, 금속/거칠기 보정, KayKit 무기 숨김 규칙을 우회해야 한다. 팀 링은 유지한다. 헤어·눈썹은 실제 GLB에서 `MASK`, alphaCutoff 0.5다.
3. **높이.** GLB에 이미 인체 높이 1.85m 정규화가 들어 있다. 무기 끝·후드·투구를 포함한 바운딩 박스로 다시 크기를 맞추지 않는다. 등록 시 `height: report.visualHeight`를 사용한다. 기존 `kit.body.s`와 판정 반경·시간·수치는 그대로 둔다.
4. **리그·클립.** `Root` / `pelvis` / `spine_01` / `spine_02` / `spine_03`, 손은 `hand_r`, `hand_l`, 머리는 `head`다. 원본 공식 리그의 `Head`를 대상 `head`로 대응했다. 내보낸 클립은 `Realistic_*` 접두사다. KayKit 마스크·소켓·ACT 이름을 그대로 쓰면 안 된다. 이동 방향별 전용 클립과 각 스킬의 전용 동작은 아직 부족하다.
5. **이동 소유권.** 게임이 이동을 결정한다. Root translation은 없애고, 골반의 Blender XY(웹 XZ) 국소 수평 이동은 최종 표시 기준 최대 0.12m로 제한했다. 이는 시각 초벌의 보수적인 중심 유지값이며 게임 이동/판정 수치가 아니다. Y축만 비교하지 않고 보정한 X축도 검사한다. 비틀림 보정의 미적 품질까지 자동 검사로 보장하지는 않는다.
6. **무기 그립.** 활성 무기를 손에 부착하고 손가락·양손7종·방패2종을 보정했다. 맨 GLB의 키 사이 보간에는 접촉 오차가 남으므로 필수 아트 모듈을 믹서 이후 적용한다. 실제 게임 혼합·주손 속도 정점 재측정·발 접지·극단 자세 관통·4대4/PvP 검증은 Claude 담당이다. 상세는 GRIPS.md를 따른다.
7. **성능.** 캐릭터당 15~25k 삼각형·3재질·GLB 5~8MB는 협의 중 제안 예산이다. 실제 수치는 보고서가 기준이며, 삼각형·재질 예산은 아직 미통과다. 독립 검토실의 자원 수명 통과는 실제 게임 프레임 성능 통과를 뜻하지 않는다.
8. **게시.** PD가 승인한 기존 게시 경로를 Claude가 사용한다. 수정20개 GLB를 아티팩트 에셋으로 다시 올리고 realistic.js의 /_blob/ id를 갱신해야 한다. Codex는 게임 파일·커밋·푸시·게시를 수행하지 않았다.

## 재생성 및 검사

공식 원본 준비: `node Tools/RealisticCharacters/fetch-official-ual.mjs`, 이어서 Blender에 포함된 Python으로 `Tools/RealisticCharacters/prepare-official-ual.py` 실행. MPFB tagged source와 CC0 시스템/선택 팩은 `.utmp/RealisticCharacters/`에 둔다. `fetch-assets.mjs <pack> Tools/RealisticCharacters/assets-roster.json`은 공식 ZIP의 필요한 엔트리만 받아 CRC32·SHA256을 확인한다. 받은 원본은 덮어 가공하지 않는다.

모델 생성: 설치된 Blender에서 `--background --factory-startup --python Tools/RealisticCharacters/build.py -- --id hunter` 실행. `--no-render`를 붙이면 GLB·원본·보고서만 다시 만든다. 전역 애드온 설치와 사용자 설정 저장 없이 프로젝트의 `.utmp`에 제작 캐시를 둔다.

`node Tools/RealisticCharacters/validate.mjs`는 실제 20개 GLB의 정점·애니메이션 유한값, 53관절 인덱스, 가중치 합, 회전 정규화, 시간 순서, 18개 클립, 공식 동작 출처, 굽기 오차·골반 범위를 검사하고 `manifest.json`을 갱신한다. 결과는 `PlaytestLogs/arena-realistic-static-2026-12-05.json`이다. 검토실의 전체 검사는 로딩·4동작 12포즈씩·8명 6회 재생성 자원 수명을 검사해 `PlaytestLogs/arena-realistic-webgl-2026-12-05.json`에 남긴다. 이 검사는 재미·아트 최종 승인·실전 검증을 대신하지 않는다.

## 이전 12-05 초벌 마감 기록 (최신 무기 그립 상태는 GRIPS.md 우선)

- **확정:** 20종 GLB·수정 가능한 Blender 원본·앞/뒤 렌더 준비. 각 53뼈·공식 Standard 동작 18개. 최종 GLB 합계 약98.1MiB, 28,000~39,531삼각형, 재질7~9개. 정적 데이터 검사20종 통과, 브라우저20종×4동작12포즈 및8명×6회 재생성 자원 증가0·콘솔error/warn0. 실제 게임 적용 통과를 뜻하지 않는다.
- **가설/미검증:** 난전에서20종을 충분히 구분할 수 있는지, 골격 보정 뒤 비틀림·접지·그립이 자연스러운지, 실제 게임 성능이 충분한지는 별도 플레이/검토가 필요하다. 기본 복장 계열 공유·거친 장비 디테일·극단 포즈 관통이 남아 있어 최종 실사 아트 품질로 승인한 상태가 아니다.
- **남은 이견/결정:** 다운로드 승인 해석에 대한 협의 이견은 Multi-Agents 원문에 남겼으며, Codex는 PD의 이번 무료 에셋 활용 제작 지시 범위에서 수행했다. 최종 아트·잠정 삼각형/재질 예산·게시 경로/LFS는 PD 판단 대상이다. 외부 게시/커밋은 수행하지 않았다.
- **상대 검토:** Claude 사전2라운드 및 build.py/retarget.py 구현검토, 실제 적용 담당 수신 확인. 나머지 제작 코드·20종 최종 외형·실전 전체를 Claude가 승인한 것은 아니다. Claude는 사냥꾼1종 옵션 로컬 연결과 실전 QA를 본 작업 세션에서 담당한다.

검사·미검증 요약은 `PlaytestLogs/arena-realistic-summary-2026-12-05.json`. 비교 이미지 `previews/roster-front.png`, `previews/roster-back.png`와 검토실을 함께 사용한다.

## 2026-12-05 PD 마감 및 적용 지시

PD 원문: “이제 이대로 마무리해주시고, 완료되면 클로드에게 바로 적용요청해주세요”. 현 상태를 이번 아트 제작의 마감 납품물로 삼고 추가 외형 제작을 종료한다. 20종 GLB는 manifest 해시와 전부 일치하며 기존 최종 검사 자료가 유효하다. Claude에게 사냥꾼부터 연결·검증 후20종 순차 적용을 즉시 요청한다. 이전의 검토 대기 상태는 이 마감·적용 지시로 갱신한다. 알려진 그립/동작/관통/접지/성능 한계와 실제 적용 여부는 별도이며, 커밋·푸시·외부 게시 경로를 새로 승인한 것으로 해석하지 않는다.
