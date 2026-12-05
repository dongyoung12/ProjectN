# 외부 에셋 기록 (WebProto/arena)

| 파일 | 팩·버전 | 제작자 | 원본 | 라이선스 | 받은 날 | 수정 |
|---|---|---|---|---|---|---|
| `kaykit/Barbarian.glb`, `Knight.glb`, `Mage.glb`, `Rogue.glb`, `Rogue_Hooded.glb` | KayKit Character Pack: Adventurers 1.0 | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 (`addons/kaykit_character_pack_adventures/Characters/gltf/`) | CC0 1.0 (`kaykit/LICENSE-Adventurers.txt`) | 2026-12-05 | 없음. 실행 중 색 곱하기·크기만 바꿈 |
| `kaykit/Skeleton_Mage.glb`, `Skeleton_Warrior.glb` | KayKit Character Pack: Skeletons 1.0 | Kay Lousberg | https://github.com/KayKit-Game-Assets/KayKit-Character-Pack-Skeletons-1.0 (`.../Characters/gltf/`) | CC0 1.0 (`kaykit/LICENSE-Skeletons.txt`) | 2026-12-05 | 없음 |
| `kaykit/weapons/Skeleton_Blade·Axe·Staff (.gltf/.bin)`, `skeleton_texture.png` | 같은 Skeletons 1.0 (`.../Assets/gltf/`) | Kay Lousberg | 위와 같음 | CC0 1.0 | 2026-12-05 | 없음 |

- PD 승인(12-05)으로 받음. Codex 선정안은 itch.io 무료판(Adventurers 2.0·Skeletons 1.1·Character Animations 1.1)이었으나, itch.io는 페이지에서 직접 눌러 받아야 해서 같은 제작자의 공식 GitHub 1.0판을 받았다. 1.0판 캐릭터 GLB에는 애니메이션 76개(해골 95개)가 들어 있어 별도 애니메이션 팩은 받지 않았다.
- 1.0판에는 Ranger(활)가 없다. 사냥꾼·궁수는 Rogue 계열 석궁으로 대체.
- 출처 표기는 의무가 아니지만 크레딧에 "Kay Lousberg (www.kaylousberg.com)"를 넣는 것을 권장.
- 받은 파일은 데이터(모델·텍스처)뿐이며 실행 파일은 없음.

## 실사풍 캐릭터 초벌 (2026-12-05, 로컬 준비)

PD의 Blender/무료 에셋 활용·실사풍 다양화 요청으로 `realistic/`에 별도 준비했다. 기존 KayKit 원본과 게임 기본 연결은 보존한다. 출처·개별 제작자·라이선스·변경·입력 SHA·연결 제한은 [실사풍 초벌 기록](realistic/README.md), 공식 라이선스 원문과 선택한 개별 파일 CRC32/SHA256은 `realistic/licenses/`가 기준이다.

- MakeHuman/MPFB v2.0.18 기본 인체·리그·변형 타깃 및 CC0 시스템 피부/눈/눈썹/헤어.
- CC0 `suits02` 중 RehmanPolanski 바이킹 복장, Donitz 수도사 로브/후드. MatCreator Guardian 부품은 초기 검토만 했고 겹침/변형 때문에 최종 GLB에서 제외, 직접 만든 갑옷으로 교체. 다른 IP 이름을 쓴 의상은 사용하지 않음.
- CC0 `hats02` 중 grinsegold Corinthian 및 javherre Templar 투구.
- Quaternius 공식 Universal Animation Library **무료 Standard**, upload `17958403`, 동봉 `License.txt`의 CC0 1.0. 공식 ZIP SHA256 `cc73fc4e495b82958207316596317a3f40b9fa38065bde1027937452da537724`, 실제 입력 GLB SHA256 `69591853d817488edaa8fd9bf8fc1d821eaeaf789f8627b3cd23b41c4ed67997`. 초기 시험의 과거 공개 미러는 최종 모델 입력에서 제외.
- 무기/장비·망토·흉갑 등 추가 조형과 천/가죽/금속 표면은 ProjectN용 Blender 코드로 직접 제작. AI 생성 피부나 다른 게임 추출물은 쓰지 않음.

MPFB 코드는 GPL 제작 도구이고 그래픽 기본 데이터는 CC0다. 도구 코드는 게임에 포함하지 않는다. 모델은 검토용 초벌이며, 전투 적용·최종 아트·성능 예산 통과 또는 게시 완료를 뜻하지 않는다. 다운로드 목록은 PD에게 먼저 제시했고 PD의 이번 무료 에셋 활용 제작 지시 범위에서 준비했다. 커밋·푸시·외부 업로드 없음.
