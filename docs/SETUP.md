# AstroX Business Suite — Setup & Operations Guide

## 1. Prerequisites

- **.NET SDK**: `.NET 9.0` (`dotnet --version`)
- **Database**: PostgreSQL 16+ (tested on PostgreSQL 17)
- **Cache / Token Revocation**: Redis 7+ (tested on Redis 8.10.3)
- **Mobile**: Node.js 20+ & Expo CLI (`npx expo`), EAS CLI (`npm i -g eas-cli`) for APK/AAB builds

## 2. Backend Configuration

Copy `.env.example` values into `backend/src/AstroX.Api/appsettings.Development.json` or `dotnet user-secrets`:

- `ConnectionStrings:PostgreSQL`: Connection string for `astrox_business_suite`
- `ConnectionStrings:Redis`: `localhost:6379,abortConnect=false`
- `Jwt:SigningKey`: Cryptographically random secret (minimum 64 chars)
- `GoogleAuth:WebClientId` / `AndroidClientId` / `ClientSecret`: Official Google OAuth 2.0 client IDs
- `GoogleDrive:RootFolderId` (and optional `SharedDriveId`): Target Google Drive folder/Shared Drive
- `GoogleDrive:ServiceAccountJsonPath` **OR** `GoogleDrive:RefreshToken`: Backend-only Drive credentials (never exposed to mobile)

## 3. Running Backend & Migrations

```powershell
cd backend
dotnet ef database update --project src/AstroX.Infrastructure --startup-project src/AstroX.Api
dotnet run --project src/AstroX.Api
```

- Health Check: `GET /api/v1/health`
- Swagger UI (non-Production): `http://localhost:5150/swagger`

## 4. Running Integration & Unit Tests

```powershell
cd backend
dotnet test AstroX.BusinessSuite.sln --verbosity minimal
```

Integration tests run against PostgreSQL (`astrox_business_suite_test`) and Redis (`localhost:6379`) using `WebApplicationFactory<Program>` and isolated Google OAuth/Drive test stubs.

## 5. Mobile App (Expo + React Native)

```powershell
cd mobile
npm install --legacy-peer-deps
npm run typecheck
npx expo start
```

Set `EXPO_PUBLIC_API_URL` (defaults to `http://10.0.2.2:5150/api/v1` for Android emulator) and `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` for Google Sign-In development/production builds.

## 6. Building Android APK & Production AAB (Phase 12)

Native Android prebuild (`com.astroxdigital.businesssuite`) is configured in `mobile/app.json` and `mobile/eas.json`.

### Option A — Cloud Build with EAS CLI (Recommended)

`eas-cli` (`16.24.1`) is ready with three build profiles in `mobile/eas.json`:
- `development`: Internal dev client APK
- `preview`: Distributable Android APK (`buildType: "apk"`)
- `production`: Signed Google Play AAB (`buildType: "app-bundle"`)

```powershell
cd mobile
eas login
eas build --platform android --profile preview      # Builds APK
eas build --platform android --profile production   # Builds Play Store AAB
```

### Option B — Local Android Gradle Release Build

On a workstation with **JDK 17** and **Android SDK (`ANDROID_HOME`)** installed:

```powershell
cd mobile
npx expo prebuild --platform android --clean
cd android
.\gradlew.bat assembleRelease   # Outputs app-release.apk
.\gradlew.bat bundleRelease     # Outputs app-release.aab
```

> **Note:** On the current build machine, JDK and Android SDK (`ANDROID_HOME`) are not installed locally; `npx expo prebuild --platform android --clean --no-install` and `npx expo export --platform android` have been verified cleanly, and EAS Cloud Build (`eas build`) or a JDK 17 + Android SDK machine can immediately produce the signed `.apk` / `.aab`.
