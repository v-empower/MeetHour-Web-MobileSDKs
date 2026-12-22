# Runs the WAR on Tomcat 11 / Java 25. Build the WAR first: mvn package (see README).
FROM tomcat:11.0-jdk25-temurin
RUN rm -rf /usr/local/tomcat/webapps/*
COPY target/meethour-example.war /usr/local/tomcat/webapps/ROOT.war
EXPOSE 8080
