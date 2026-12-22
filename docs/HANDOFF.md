# 이어서 작업하기

현재 앱, 데이터, 테스트, 문서는 모두 완성된 상태입니다. 검증 결과는 [TEST_REPORT.md](TEST_REPORT.md)에 있습니다.

## 시작하기

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start.ps1
powershell -ExecutionPolicy Bypass -File scripts/verify.ps1 -E2E
```

두 스크립트는 정책 변경 없이 해당 실행에만 적용됩니다. `npm start`나 `npm run preview`가 켜진 상태에서는 Windows가 `dist` 파일을 잠가 빌드가 실패할 수 있으니 먼저 끄세요.

## 남은 일

- 팀 시연 영상을 공개해도 되는지 팀원에게 확인 (영상 속 음식 사진과 지도의 권리 포함)
- 프로젝트 라이선스를 팀원과 결정
- 식단 근거 확대: 식당에 직접 확인한 정보를 `data/curated/diet_evidence.json`에 출처와 함께 추가
- AI로 번역한 6개 언어를 원어민에게 검수받기
- 회원 기능까지 공개하려면 서버를 올릴 곳 정하기 ([필요한 설정](ARCHITECTURE.md#서버))
- 전화로 확인할 후보: 데이비건, 키코비건베이크숍, 이로운비건 (상호에 비건이 있지만 근거를 찾지 못함)
- 실제 관광객 사용성 평가

## 자주 고치는 곳

| 바꿀 것 | 파일 |
| --- | --- |
| 조건 판정 규칙 | `src/lib/diet.ts` |
| 점수식과 기본값 | `src/lib/score.ts` (바꾼 뒤 `npm run experiment`) |
| 화면 문구 | `src/lib/i18n.ts`, `src/lib/locales/*.json` (바꾼 뒤 `npm run locales:check`) |
| 서버 API와 DB | `server/app.ts`, `server/db.ts` |
| 체인점 알레르기 표 링크 | `src/lib/chains.ts` |
| 데이터 병합 규칙 | `pipeline/build.py` (바꾼 뒤 `pipeline/validate.py`) |
| 화면 캡처 | `node scripts/shots.mjs <출력 폴더> <언어>` (임시 DB로 서버를 켠 뒤) |
| 앱 시연 영상 | `node scripts/record.mjs <프레임 폴더>` 후 `python scripts/encode.py <프레임 폴더> <출력 이름>` |
| 캐릭터와 앱 아이콘 | `python scripts/mascot.py <발표 자료.pdf>` (`pymupdf` 필요) |
