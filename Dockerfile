# KeyLine: 프론트(React) + 백엔드(Spring Boot)를 컨테이너 하나로 묶는다.
# 1) node에서 프론트 빌드 → 2) gradle에서 프론트 결과물을 static 리소스로 넣어 jar 빌드 → 3) JRE만 있는 가벼운 이미지로 실행
# 같은 서버가 화면과 API를 함께 내보내므로 CORS 설정이 필요 없고, 세션 쿠키도 그대로 쓸 수 있다.

# ---------- 1. 프론트엔드 빌드 ----------
FROM node:22-alpine AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

# ---------- 2. 백엔드 빌드 ----------
FROM eclipse-temurin:21-jdk AS backend
WORKDIR /app/backend
# 의존성 다운로드 층을 먼저 만들어 두면 소스만 바뀌었을 때 빌드가 빨라진다
COPY backend/gradlew backend/settings.gradle backend/build.gradle ./
COPY backend/gradle ./gradle
RUN chmod +x gradlew && ./gradlew dependencies --no-daemon -q > /dev/null
COPY backend/src ./src
COPY --from=frontend /app/frontend/dist ./src/main/resources/static
RUN ./gradlew bootJar --no-daemon -x test -q

# ---------- 3. 실행 ----------
FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=backend /app/backend/build/libs/*.jar app.jar
# Render 같은 PaaS는 PORT 환경 변수로 포트를 알려준다 (application.properties에서 server.port=${PORT:8080})
ENV PORT=8080
# 서버 시각을 한국 시간으로 (Render 서버는 UTC라서, 안 맞추면 기록 시각과 OEE의 근무 시간 계산이 9시간 어긋난다)
ENV TZ=Asia/Seoul
EXPOSE 8080
# 무료 플랜 메모리(512MB)에 맞춰 힙을 컨테이너 메모리 비율로 제한
ENTRYPOINT ["java", "-XX:MaxRAMPercentage=70", "-Duser.timezone=Asia/Seoul", "-jar", "app.jar"]
