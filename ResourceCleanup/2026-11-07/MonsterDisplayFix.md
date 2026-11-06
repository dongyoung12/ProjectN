# 2D 몬스터 표시 복구

## 원인

- 추출된 SpriteCharacterLit와 ScreenSpaceDecal 셰이더는 `DummyShaderTextExporter`의 임시 코드였다. 스프라이트 투명도·팔레트 복원·깊이 기반 그림자 투영이 없었다.
- 몬스터 프리팹의 그림자 메시가 Unity 기본 큐브여서 임시 셰이더로 큐브 표면이 보였다.
- 2D 몬스터의 표시 컴포넌트 1,124개가 참조하는 스크립트 GUID `6baa6d618e3683ee2fd4fce98a7ce001`이 없었다. 해당 컴포넌트에 팔레트, 압축 여부, 기본 색상 정보는 보존되어 있었다.

## 적용

- `Assets/DGB/Recovered/RecoveredSpriteDisplay.cs`: 원래 GUID로 표시 컴포넌트를 복원한다. 몬스터 전용 복구 셰이더에만 동작하며, 각 렌더러의 기존 팔레트와 BaseColor를 MaterialPropertyBlock으로 전달한다. 에디터 배치와 런타임 모두 자동 적용된다.
- `MonsterSprite.shader`: 원본 이미지의 R 채널을 0–255 팔레트 인덱스로 해석한다. 팔레트의 RGB 및 알파와 원본 이미지 알파를 결합하고 투명 렌더링한다. 원본 렌더러에 저장된 검정 RGB 대신 표시 컴포넌트의 BaseColor를 사용하며, 렌더러 알파는 유지한다.
- `2dsprite_mon_common`, `2dsprite_mon_unlit`, `2dsprite_mon_unlit_fire` 재질 3개를 복구 셰이더로 연결하고 투명 큐·ZWrite Off로 설정한다.
- 기존 ScreenSpaceDecal 셰이더는 씬 깊이로 월드 좌표를 복원하고 큐브 내부 표면에만 그림자를 투영하도록 수정한다. 실제 그림자 표시에는 URP Depth Texture가 필요하며 현재 PC 파이프라인에는 켜져 있다. 바닥이 없는 곳에서는 큐브 자체를 표시하지 않는다.
- `PaletteTextureImport.cs`: 보존된 몬스터 시트와 `Texture2D/character_*`의 인덱스·팔레트에 손실 압축과 밉맵을 적용하지 않는다. 인덱스 값이 바뀌어 엉뚱한 팔레트 색을 선택하는 현상을 방지한다. 원본의 sRGB 설정과 스프라이트 분할 정보는 유지한다.

PNG·프리팹·애니메이션의 GUID와 스프라이트 fileID는 변경하지 않는다. `_DecodedTextures`는 그대로 보존한다. 원작 게임 전용 코드 전체나 전투·염색·사망 효과를 복원하는 작업은 아니다. 다른 Missing Script는 계속 남아 있을 수 있다.

## 검증

Unity 메뉴 `Tools > ProjectN > Validate Monster Display`로 검사한다. 현재 씬 대신 별도의 프리뷰 씬을 사용하며, 결과와 PNG를 `Logs/MonsterDisplayValidation/`에 저장한다. 배치 실행 진입점은 `ProjectN.Resources.Editor.MonsterDisplayValidation.Run`이다.

- 프리팹 1,069개, SpriteRenderer 1,124개, 애니메이션 클립 9,481개
- 스프라이트 애니메이션 곡선 9,857개, 키 53,950개
- 재질 3종 및 팔레트 변형 몬스터의 렌더링을 확인
- `mon_cmn_000000`의 원본 인덱스+팔레트와 기존 복원 이미지의 불투명 픽셀 표본 4,624개 일치
- 원본부터 빈 효과용 SpriteRenderer 5개와 null 프레임만 있는 애니메이션 곡선 6개는 경고로 보고한다. 이 11건의 원본 데이터는 수정하지 않는다.

수정 전 재질 3개와 그림자 셰이더는 `ResourceArchive/2026-11-07/MonsterDisplayFix/Assets/`에 보존한다.
