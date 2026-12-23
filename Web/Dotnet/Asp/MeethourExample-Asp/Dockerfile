# Builds and runs the example on .NET 11. Until meethour 1.1.0 is on nuget.org, ./local-packages must hold it (see README).
FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src
COPY . .
RUN dotnet publish MeethourExample-Asp.csproj -c Release -f net11.0 -o /out

FROM mcr.microsoft.com/dotnet/aspnet:11.0
WORKDIR /app
COPY --from=build /out .
ENV ASPNETCORE_URLS=http://+:8080
# The .NET images ship an unprivileged 'app' user (APP_UID); port 8080 needs no root.
USER $APP_UID
EXPOSE 8080
ENTRYPOINT ["dotnet", "MeethourExample-Asp.dll"]
