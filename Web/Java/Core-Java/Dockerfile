# Runs the WAR on Tomcat 11 / Java 25. Build the WAR first: mvn package (see README).
FROM tomcat:11.0-jdk25-temurin
RUN rm -rf /usr/local/tomcat/webapps/*
COPY target/meethour-example.war /usr/local/tomcat/webapps/ROOT.war
# Run Tomcat as an unprivileged user; it needs to write its work, temp, logs and unpacked webapps.
RUN groupadd --system app && useradd --system --gid app --no-create-home app \
    && chown -R app:app /usr/local/tomcat/webapps /usr/local/tomcat/work /usr/local/tomcat/temp /usr/local/tomcat/logs
USER app
EXPOSE 8080
