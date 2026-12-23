# KeyLine

키보드 조립 작업장용 생산·재고 관리 웹 서비스. 2026-2 인터넷프로그래밍및응용 텀 프로젝트.

- 구동 URL: https://keyline-8lqx.onrender.com
- API 문서: https://keyline-8lqx.onrender.com/swagger-ui

![대시보드](docs/screenshots/dashboard.png)

## 개요

제조 공장의 업무 시스템인 MES(생산 실행)와 ERP(재고·구매)의 기본 기능을 소규모 조립 작업장 기준으로 구현한 프로젝트입니다.

- 대상: 주문을 받아 키보드를 조립·판매하는 소규모 업체의 사내 시스템 (관리자, 생산 담당, 작업자)
- 대상 제품: 키보드 (기판·스위치·케이스·키캡 조립). 부품 구성, 공정 순서, 부품 로트 관리 요소 포함
- 구현 항목: BOM(부품 구성표), 로트 추적, 라우팅(공정 순서), 설비 가동률(OEE)

업무 흐름:

```
주문 → 작업 지시 → 조립 → 검사 → 포장 → 출하
       부품 부족 시   시리얼 발급   불합격 시          시리얼-고객
       승인 불가      로트 차감     불량 유형 필수      연결
```

## 접속

| 역할 | 아이디 | 비밀번호 | 첫 화면 |
|---|---|---|---|
| 관리자 | admin | admin1234 | 대시보드 (전체 기능, 사용자 관리, 감사 로그) |
| 생산 담당 | manager | manager1234 | 대시보드 (주문, 작업 지시 승인, 입고, 품질) |
| 작업자 | worker1 | worker1234 | 작업대 (조립, 검사, 포장) |

- 로그인 화면의 역할 버튼으로 비밀번호 입력 없이 로그인 가능
- Render 무료 플랜. 접속이 한동안 없었으면 첫 로딩에 30초~1분 소요
- 서버 재시작 시 샘플 데이터(최근 2주치)가 초기 상태로 다시 생성됨

## 주요 화면

| 작업 지시 | 작업대 (작업자) |
|---|---|
| ![작업 지시](docs/screenshots/work-orders.png) | ![작업대](docs/screenshots/workstation.png) |
| 상태별 보드. 부품 부족 시 승인 불가, 부족 부품 입고 화면으로 이동 | 시리얼 스캔 시 현재 공정 버튼만 표시. 불합격 시 불량 유형 필수 |

| 로트 추적 | 품질 분석 |
|---|---|
| ![로트 추적](docs/screenshots/trace-lot.png) | ![품질 분석](docs/screenshots/quality.png) |
| 로트 → 사용 완제품·출하 고객, 시리얼 → 사용 부품 로트. 로트 격리 | 불량 유형 파레토, 제품별 직행률, 불합격률이 높은 의심 로트 |

| 설비·가동률 |
|---|
| ![설비·가동률](docs/screenshots/equipment-detail.png) |
| 설비 정지·재가동 기록, 설비별 OEE와 계획 시간 손실 구성 |

## 기능 목록

- 대시보드: 지연 주문, 정지 설비, 공정별 대기 수량, 재고 경고, 최근 14일 생산 실적
- 주문: 수량 입력 시 BOM 기준 부품 충족 여부 표시
- 작업 지시: 승인 시 부품 예약. 부품 부족 시 승인 불가
- 작업대: 시리얼 단위로 조립·검사·포장 처리. 라우팅 순서 외 공정과 정지 설비 공정은 처리 불가
- 재고: 부품별 재고, 로트 목록, 입출고 이력. 생산 투입 시 오래된 로트부터 차감(선입선출)
- 품질: 불량 유형별 건수, 직행률, 의심 로트
- 추적: 시리얼 ↔ 부품 로트 양방향 조회
- 설비: 정지·재가동 기록, OEE(가동률 × 성능 × 품질)
- 관리: 부품·제품·BOM·라우팅 편집, 사용자 관리, 감사 로그

## 프론트엔드 구현

- React Router: 화면 13개를 페이지 새로고침 없이 전환. 역할별로 메뉴와 첫 화면 분리
- TanStack Query: API 응답 캐시. 입고·승인 등 데이터 변경 후 관련 쿼리 재조회
- URL 쿼리로 화면 연결: `/inventory?receive=2&qty=72` → 입고 창 자동 입력, `/trace?lot=로트번호` → 추적 결과 표시
- 입력 검증: 불량 유형 미선택 시 저장 불가, 라우팅 규칙 위반 시 저장 전 경고. 서버에서 재검증
- MUI(표·폼·다이얼로그), Recharts(차트)

## 샘플 데이터

- 에이스부품 적축 스위치 로트(`L-SW-RED-…`)는 불량률이 높게 설정됨. 품질 → 의심 로트, 추적 화면에서 확인
- 외관 검사대(QC-01)는 정지 상태로 시작. 재가동 전까지 TKL 키보드의 외관 검사 공정 처리 불가
- TKL 키보드(갈축) 2대 작업 지시는 승인 대기 상태이며 갈축 스위치가 부족함. 승인 불가 → 입고 → 승인 흐름 확인용
- 확인 순서 예: manager로 대시보드 → 작업 지시 승인 → worker1로 작업대 검사 → manager로 품질 → 추적 → 설비·가동률

### OEE 계획 시간 기준

설비별로 당일 첫 작업 시작부터 마지막 작업 종료까지를 계획 시간으로 잡음(근무 시간 09:00~18:00 내).
작업이 없는 시간은 손실에서 제외. 하루 종일 설비를 돌리지 않는 소규모 작업장 기준.

## 기술 스택

- 프론트엔드: React 18, TypeScript, Vite, React Router, TanStack Query, MUI, Recharts
- 백엔드: Java 21, Spring Boot, Spring Data JPA, Spring Security(세션 로그인), H2
- 배포: Docker 멀티 스테이지 빌드, Render

프론트 빌드 결과를 Spring Boot 정적 리소스에 포함해 컨테이너 하나로 실행합니다.

## 폴더 구조

```
backend/src/main/java/com/keyline/
  auth/         로그인, 사용자, 권한
  common/       공통 응답, 예외 처리, 감사 로그
  masterdata/   부품, 제품, BOM, 라우팅
  inventory/    로트, 입고, 재고 이동 이력
  order/        판매 주문
  production/   작업 지시, 유닛(시리얼), 공정 실적, 검사
  equipment/    설비, 정지 기록, OEE
  trace/        로트 추적
  dashboard/    대시보드 집계
  seed/         샘플 데이터 생성
frontend/src/
  pages/        화면
  components/   공통 컴포넌트
  api/          API 호출
  auth/         로그인 상태
```

## 로컬 실행

Docker 사용:

```bash
docker build -t keyline .
docker run -p 8080:8080 keyline
```

http://localhost:8080 으로 접속.

따로 실행할 경우 백엔드는 `backend`에서 `./gradlew bootRun`(Java 21),
프론트는 `frontend`에서 `npm install` 후 `npm run dev`. http://localhost:5173 으로 접속.

테스트: `backend`에서 `./gradlew test` (30개. 동시 조립 시 재고 차감, 공정 순서, 설비 정지, OEE 계산 등)
