# Classroom Monitor Mobile

Expo + React Native application for iOS and Android.

## Configure the API address

Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL` to the Express API root, including `/api`. The app prints the resolved API URL in the Expo development console and shows a specific configuration error if it is missing or invalid. Restart Expo after changing `.env`.

The backend binds to `0.0.0.0:5050`, so it accepts connections from devices on the network. For local development:

- Android emulator: `http://10.0.2.2:5050/api`
- iOS simulator: `http://127.0.0.1:5050/api`
- Physical Android/iOS device: set the Mac's current Wi-Fi address, for example `http://192.168.1.25:5050/api`. On macOS, check it with `ipconfig getifaddr en0` (or `en1` if Wi-Fi uses that interface). The phone and Mac must be on the same reachable network, and macOS firewall rules must allow port 5050.

A LAN address can change after reconnecting. The simplest stable alternative is an HTTPS development tunnel to port 5050 and setting `EXPO_PUBLIC_API_URL` to its forwarding URL plus `/api`. A reserved tunnel domain stays stable but usually requires a tunnel-provider account; a free ephemeral tunnel URL can change when restarted. Expo's `--tunnel` option only tunnels the Metro development server, not this backend.

`EXPO_PUBLIC_` values are bundled into the app; put only the public API address there, never credentials or secrets.

## Production builds

The EAS `production` profile sets production validation. It refuses to resolve Expo configuration unless `EXPO_PUBLIC_API_URL` is a deployed HTTPS domain ending in `/api`; localhost, direct IP addresses, and private LAN hosts are rejected. Configure the real deployed backend URL in the EAS `production` environment as the public variable `EXPO_PUBLIC_API_URL` before building. No production API host is configured in this repository.

To check production configuration locally after deployment, provide the real URL without saving it in source control:

```sh
EXPO_PUBLIC_BUILD_ENV=production EXPO_PUBLIC_API_URL=https://your-deployed-api.example/api npx expo config --type public
```

Replace the example with the deployed backend's HTTPS API root. Do not generate a distributable APK until that backend is deployed and reachable from the intended devices.

## Run

```sh
npm install
npm start
```

Sign-in uses the backend's `/auth/login` and `/auth/me` endpoints. The access token is stored in Expo SecureStore. Passwords are held only in the login screen while the user is signing in.
