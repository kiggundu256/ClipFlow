# ClipFlow Mobile

Flutter client for Android and iOS. Both platforms use the shared ClipFlow API and workspace subscriptions.

## Requirements

- Flutter 3.35.4 (stable)
- Android Studio / Android SDK for Android builds
- Xcode for iOS builds (macOS only)

## Generate native project folders

The Dart application source is checked in here. Native platform scaffolding is generated from the pinned Flutter SDK so the Android and iOS projects stay aligned:

```bash
cd apps/mobile
flutter create --platforms=android,ios --org com.infinitechnologies --project-name clipflow_mobile --no-pub .
flutter pub get
```

Alternatively run `bash scripts/bootstrap-platforms.sh` from this directory.

## Run locally

Start the ClipFlow web/API service, then:

```bash
flutter run --dart-define=CLIPFLOW_API_URL=http://10.0.2.2:3000
```

Use `http://10.0.2.2:3000` for the Android emulator. For iOS Simulator use `http://127.0.0.1:3000`; for a physical phone use the computer's reachable LAN address during local development. Production builds must use the HTTPS production API origin.

## Current implementation stage

- Login and registration UI.
- Secure storage for the opaque mobile session token.
- Bearer-token API client.
- Session restoration and logout.
- Initial dashboard and navigation shell.

The planner, media library, channel management, publishing, billing and notifications screens are navigation placeholders until their shared API endpoints and mobile workflows are completed. This is an initial foundation, not a store-ready release.
