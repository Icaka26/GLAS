# ГЛАС mobile builds

## Android APK

1. Sign in to the Expo account you want to use:
   ```powershell
   npx eas-cli@latest login
   ```
2. Link this app to an EAS project:
   ```powershell
   npx eas-cli@latest build:configure
   ```
3. Build an installable APK:
   ```powershell
   npx eas-cli@latest build --platform android --profile preview
   ```
4. Open the finished build link on the Android phone and install the APK.

## iPhone with TestFlight

TestFlight distribution requires an Apple Developer membership. After linking
the EAS project and configuring Apple credentials:

```powershell
npx eas-cli@latest build --platform ios --profile production
npx eas-cli@latest submit --platform ios --latest
```

Install the app from TestFlight after Apple processes the build.

## Build environment

The local `.env` file is excluded from EAS uploads. Add these client
configuration variables to the EAS `preview` and `production` environments
before building:

- `EXPO_PUBLIC_API_URL`
- `EXPO_PUBLIC_SUPABASE_URL`
- `EXPO_PUBLIC_SUPABASE_ANON_KEY`

Without them, the app may install but backend-dependent features will not work.

The public map does not require a map API key. It uses Leaflet with CARTO/OpenStreetMap
tiles, loaded from the internet. Put `EXPO_PUBLIC_API_URL` in `mobile/.env`; for a
physical phone, use the computer's LAN IP, for example `http://192.168.1.20:8000`.
