# CardValue

Expo Android trading-card scanner using the official CardSight AI JavaScript SDK.

## Current integration
- Multi-card photo identification through CardSight.
- Sports cards and supported TCG catalog categories.
- Per-card High / Medium / Low confidence and set-level / unidentified handling.
- Parallel variant candidates displayed as suggestions, not confirmed matches.
- eBay completed-sale pricing request for exact card IDs; recent raw sales displayed individually.
- Asking-price comparison against the average of returned raw completed-sale records.
- API key stored using Expo SecureStore on the Android device.

## Accuracy and capability limits
This is not a 100%-accurate identifier or authenticator. Confirm year, set, number, parallel, language, condition, error status and grade against the physical card. Pricing may be sparse or non-comparable. No value is fabricated when there is no exact catalog match or no sales data.

The camera currently captures a still photo. Continuous live AR tracking with price labels attached to moving cards is not implemented; it requires a native Android computer-vision/tracking module and separate testing.

CardSight currently advertises 750 API calls per month on its free tier. Identification and pricing calls are billed. Check the provider dashboard for current usage and limits.

## API key safety
The key is not hard-coded into the repository and is stored using Android secure storage. A key used by a client app can still potentially be extracted from a rooted or instrumented device. Do not distribute this APK publicly with a personal API key; a public release should proxy requests through a backend.

## Build
GitHub Actions runs an EAS preview build to create an installable Android APK. The workflow requires the EXPO_TOKEN GitHub Actions secret.
