# ASR Public Directory — Android Mobile App (Flutter)

Android-first Flutter starter client built for low-cost Android devices and slower rural internet connections.

## Prerequisites

- Flutter SDK (3.22+ recommended)
- Android Studio / Android SDK

## Run Locally

1. Start the backend API from the repository root (`npm run dev`).
2. Inside `apps/mobile`:

```bash
flutter pub get
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000/api/v1
```

(`10.0.2.2` maps to `localhost` from the Android Emulator.)
