# Joining process workflow

This document describes how the Impostor app lets players create or join a room, how invite links and QR codes are generated, and which Firebase Realtime Database requirements are needed to reproduce the same flow.

## Prerequisites

- A Firebase project with **Realtime Database** enabled. Copy the database URL (for example `https://<project-id>.firebaseio.com`).
- Create an `.env.local` file in the project root (`impostor/.env.local`) with the following keys:

  ```bash
  VITE_FIREBASE_API_KEY=<your-api-key>
  VITE_FIREBASE_AUTH_DOMAIN=<your-auth-domain>
  VITE_FIREBASE_DATABASE_URL=<your-realtime-database-url>
  VITE_FIREBASE_PROJECT_ID=<your-project-id>
  VITE_FIREBASE_STORAGE_BUCKET=<your-storage-bucket>
  VITE_FIREBASE_MESSAGING_SENDER_ID=<your-sender-id>
  VITE_FIREBASE_APP_ID=<your-app-id>
  ```

- Install dependencies and run the app from the project directory (`impostor`):

  ```bash
  npm install
  npm run dev
  ```

### Recommended Realtime Database rules

The app performs unauthenticated reads and writes to the `rooms` branch. For a development/demo environment you can use permissive rules like:

```json
{
  "rules": {
    "rooms": {
      ".read": true,
      ".write": true
    },
    "temp": {
      ".read": false,
      ".write": true
    }
  }
}
```

**Do not use these permissive rules in production.** In a live deployment, require authentication, validate the structure of `rooms` and `players`, limit writes to the current room participant, and rate-limit room creation/join attempts to deter abuse. For example:

```json
{
  "rules": {
    "rooms": {
      "$room": {
        ".read": "auth != null",
        ".write": "auth != null",
        "players": {
          "$player": {
            ".write": "auth.uid == $player",
            ".validate": "newData.hasChildren(['name', 'isAdmin', 'joinedAt'])"
          }
        }
      }
    }
  }
}
```

See the [Firebase Realtime Database security guide](https://firebase.google.com/docs/database/security) for additional production-ready patterns.

## Data model touched during joining

Rooms live under `rooms/{roomCode}` and follow this shape when created:

```json
{
  "roomCode": "1234",
  "status": "lobby",
  "adminId": "<playerId>",
  "createdAt": 1730000000000,
  "players": {
    "<playerId>": { "name": "Host", "isAdmin": true, "joinedAt": 1730000000000 }
  },
  "game": null,
  "settings": {
    "language": "en",
    "selectedAgeGroups": ["18-25", "26-40", "41-65"],
    "showCategory": true
  }
}
```

- Player IDs are generated with `push(ref(database, 'temp')).key`.
- Joiners are added at `rooms/{roomCode}/players/{playerId}` with `isAdmin: false`.
- The `temp` branch is only used to leverage Firebase's `push` key generator for unique IDs; the app does not persist data under `temp`. In production, lock `temp` to write-only access and periodically clear it so it cannot be misused as a data store.

## Host flow (create & share)

1. The host opens `/` and enters their name.
2. Clicking **Create Room** runs `createRoom` (see `Home.jsx`):
   - A unique 4-digit `roomCode` is generated (1000-9999). The code is checked against existing entries and regenerated until an unused value is found. The room is only written to `rooms/{roomCode}` once a free code is available. For production, prefer longer or alphanumeric codes to reduce brute force risk.
   - The host player is saved as `adminId` and marked `isAdmin: true`.
   - `playerId` and `playerName` are stored in `sessionStorage` for later checks.
   - The host is redirected to `/room/{roomCode}`.
3. Inside `/room/{roomCode}` (`Room.jsx`):
   - The room code is shown; clicking it copies the 4-digit code.
   - **📋 Copy Invite Link** copies `https://<app-origin>/join/{roomCode}` to the clipboard.
   - **📱 Show QR Code** toggles a QR (generated via `qrcode.react`) that encodes the same invite link, so joiners can scan it from any device.

## Joiner flow (using code, link, or QR)

1. The joiner arrives at `/join/{roomCode}` (through the shared link or scanning the QR code). `JoinRoom.jsx`:
   - Fetches `rooms/{roomCode}` to ensure it exists and is still in `status: "lobby"`.
   - If the joiner already has a `playerId` in `sessionStorage` and is listed in `rooms/{roomCode}/players`, they are redirected back to the room automatically.
2. The joiner enters their name and clicks **Join Room**:
   - A new `playerId` is created with `push(ref(database, 'temp')).key`.
   - An entry is written to `rooms/{roomCode}/players/{playerId}` with `isAdmin: false` and `joinedAt`.
   - `playerId` and `playerName` are stored in `sessionStorage`.
   - The user is navigated to `/room/{roomCode}` and appears in the lobby player list.
3. Alternatively, the joiner can enter the 4-digit code on `/` and the same checks/writes occur via `Home.jsx`’s `joinRoom`.

## End-to-end replication checklist

1. Set up `.env.local` with your Firebase keys and ensure Realtime Database rules permit the reads/writes above.
2. Start the app locally (`npm run dev`) or deploy it so `window.location.origin` is reachable by invitees.
3. Host creates a room, then shares either the 4-digit code, the invite link, or the QR code from `/room/{roomCode}`.
4. Joiners open the link/scan the QR or enter the code on `/`, provide a display name, and are added under `rooms/{roomCode}/players`.
5. Once the lobby has at least two players, the host can start the game; further joins are blocked after the status changes from `lobby`.
