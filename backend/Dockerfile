FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY AstroX.BusinessSuite.sln ./
COPY src/AstroX.Domain/AstroX.Domain.csproj src/AstroX.Domain/
COPY src/AstroX.Application/AstroX.Application.csproj src/AstroX.Application/
COPY src/AstroX.Infrastructure/AstroX.Infrastructure.csproj src/AstroX.Infrastructure/
COPY src/AstroX.Api/AstroX.Api.csproj src/AstroX.Api/

RUN dotnet restore src/AstroX.Api/AstroX.Api.csproj

COPY src/ src/
RUN dotnet publish src/AstroX.Api/AstroX.Api.csproj -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS runtime
WORKDIR /app

# Native dependencies required by QuestPDF (SkiaSharp / fontconfig) on Linux
RUN apt-get update && apt-get install -y --no-install-recommends \
    libfontconfig1 \
    libfreetype6 \
    fontconfig \
    fonts-dejavu-core \
    && rm -rf /var/lib/apt/lists/*

ENV ASPNETCORE_ENVIRONMENT=Production
ENV ASPNETCORE_URLS=http://0.0.0.0:8080
EXPOSE 8080

COPY --from=build /app/publish .
ENTRYPOINT ["sh", "-c", "dotnet AstroX.Api.dll --urls http://0.0.0.0:${PORT:-8080}"]
