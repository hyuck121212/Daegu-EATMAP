# 이어서 작업하기

현재 앱, 데이터, 테스트, 문서는 모두 완성된 상태입니다. 검증 결과는 [TEST_REPORT.md](TEST_REPORT.md)에 있습니다.

## 시작하기

```powershell
powershell -ExecutionPolicy Bypass -File scripts/start.ps1
powershell -ExecutionPolicy Bypass -File scripts/verify.ps1 -E2E
```

두 스크립트는 정책 변경 없이 해당 실행에만 적용됩니다. `npm run preview`가 켜진 상태에서는 Windows가 `dist` 파일을 잠가 빌드가 실패할 수 있으니 먼저 끄세요.

## 남은 일

- 원래 팀 마스코트와 기획 자료의 공개 사용 여부를 팀원에게 확인
- 프로젝트 라이선스를 팀원과 결정
- 식단 근거 확대: 식당에 직접 확인한 정보를 `data/curated/diet_evidence.json`에 출처와 함께 추가
- 인도네시아어 등 추가 언어: 검수된 번역을 구하면 `src/lib/i18n.ts`에 추가
- 실제 관광객 사용성 평가

## 자주 고치는 곳

| 바꿀 것 | 파일 |
| --- | --- |
| 조건 판정 규칙 | `src/lib/diet.ts` |
| 점수식과 기본값 | `src/lib/score.ts` (바꾼 뒤 `npm run experiment`) |
| 화면 문구 | `src/lib/i18n.ts` |
| 데이터 병합 규칙 | `pipeline/build.py` (바꾼 뒤 `pipeline/validate.py`) |
| 화면 캡처 | `node scripts/shots.mjs <출력 폴더> <en 또는 ko>` |
