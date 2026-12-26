# 선생님 보스전

## 실행
npm install
npm run dev   # http://localhost:3000 (탭 여러 개로 테스트)

## 밸런스 시뮬레이터
node sim.js                                     # 난이도별 요약 (casual)
node sim.js --diff mid --size 3 --level mid     # 중간고사 3인
node sim.js --diff quiz --size 1                # 쪽지시험 솔로, 직업별
node sim.js --jobs honor,leader --teacher math --diff final --level pro

## 리더보드 DB

Postgres 주소를 환경변수 `DATABASE_URL` 로 넣으면 기록이 계속 남는다. 안 넣으면 `data/` 폴더에 저장된다(Render 에서는 재시작하면 지워짐).

## Render 배포
Build Command: npm install --include=dev && npm run build
Start Command: npm start
(인스턴스 1개만 사용 — 파티가 서버 메모리에 있음)

## 수정 위치
- 선생님(보스): teachers.js (페이즈별 공격 목록)
- 난이도: difficulty.js
- 선생님 그림: teacher-images/ 에 국어.png 처럼 넣기
- 나머지 그림: lib/art.ts
- 직업 밸런스, 히든 직업 이름: jobs.js (네크로맨서 해골은 necro.js)
- 히든 선생님(악몽 kk산타): teachers.js 의 hidden: true
- 버티기 선생님(학생주임): teachers.js 의 survive: 페이즈마다 버틸 초
- PVP서버(보스 스킬 목록, 체력): pvp.js
- 맵 크기: shared/movement.js (W, H)
- 홈 교실 스킬 이펙트: lib/homeFx.ts
- 배경음악·효과음: lib/sound.ts (곡은 TRACKS, 효과음은 SFX, 전체 크기는 BGM_BASE / SFX_BASE)
- 게임 규칙 숫자: game.js 맨 위 C
- 이동/대시: shared/movement.js
