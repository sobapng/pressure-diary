# Стадия сборки
FROM gradle:8.12-jdk17 AS build
WORKDIR /app
COPY . .
RUN gradle buildFatJar --no-daemon

# Стадия запуска
FROM eclipse-temurin:17-jre-alpine
WORKDIR /app
COPY --from=build /app/build/libs/pressure-diary-0.0.1-all.jar app.jar
CMD ["java", "-jar", "app.jar"]
