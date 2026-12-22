# Runs the Spring Boot jar on Java 25. Build the jar first: mvn package (see README).
FROM eclipse-temurin:25-jre
WORKDIR /app
COPY target/meethour-example.jar app.jar
# Run as an unprivileged user.
RUN groupadd --system app && useradd --system --gid app --no-create-home app
USER app
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "app.jar"]
