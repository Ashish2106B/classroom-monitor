# Classroom Monitor Mobile

Expo + React Native application for iOS and Android.

## Configure the API address

Copy `.env.example` to `.env` and set `EXPO_PUBLIC_API_URL` to the Express API root, including `/api`.

- Android emulator: `http://10.0.2.2:5050/api`
- iOS simulator: `http://127.0.0.1:5050/api`
- Physical device: use the development computer's reachable LAN address, for example `http://192.168.1.25:5050/api`.

Restart Expo after changing the value. The `EXPO_PUBLIC_` prefix makes this address part of the client bundle; do not put credentials or secrets in it. Use HTTPS for deployed environments.

## Run

```sh
npm install
npm start
```

Sign-in uses the backend's `/auth/login` and `/auth/me` endpoints. The access token is stored in Expo SecureStore. Passwords are held only in the login screen while the user is signing in.
