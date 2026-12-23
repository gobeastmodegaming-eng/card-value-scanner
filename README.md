# CardValue

An Expo React Native app for scanning trading cards and comparing market value with a seller's asking price.

## Current first build
- Dark collector-focused interface
- Android camera permission flow and live camera preview
- Card photo capture and preview
- Asking-price input and market-value comparison layout

## Important: what is not connected yet
The camera can capture a card, but automatic card recognition and recent sold-price lookup are not implemented yet. The app does not claim a captured photo has been identified or valued. Those require an identification/data service and a backend/API integration.

## Run locally
```bash
npm install
npx expo start
```

## Build an installable Android APK with EAS
```bash
npm install
npx eas-cli@latest build --platform android --profile preview
```

The `preview` profile in `eas.json` produces an APK suitable for installing directly on an Android phone. EAS Build runs in Expo's cloud, so a PC is not required.

See [Expo EAS Build](https://docs.expo.dev/build/introduction/) and [Expo Camera](https://docs.expo.dev/versions/latest/sdk/camera/).
