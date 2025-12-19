# Firebase Realtime Database Setup Guide

This guide explains how to set up Firebase Realtime Database for the Lobo game to enable real-time multiplayer functionality.

## Prerequisites

- A Firebase project (if you don't have one, create it at [Firebase Console](https://console.firebase.google.com/))
- Firebase project already configured with Firestore, Auth, and Storage (as per existing setup)

## Step 1: Enable Firebase Realtime Database

1. Go to [Firebase Console](https://console.firebase.google.com/)
2. Select your project (or create a new one)
3. In the left sidebar, click on **Build** > **Realtime Database**
4. Click **Create Database**
5. Choose a database location (select the one closest to your users for better performance)
6. Start in **Test mode** for development (you can set up security rules later)
7. Click **Enable**

## Step 2: Get Your Database URL

After creating the database, you'll see your database URL at the top of the Realtime Database page. It will look like:

```
https://<your-project-id>-default-rtdb.firebaseio.com
```

or for some regions:

```
https://<your-project-id>-default-rtdb.<region>.firebasedatabase.app
```

Copy this URL - you'll need it for the next step.

## Step 3: Update Environment Variables

Create or update the `.env.local` file in the `lobo-game` directory with the following content:

```bash
VITE_FIREBASE_API_KEY=your-api-key
VITE_FIREBASE_AUTH_DOMAIN=your-auth-domain
VITE_FIREBASE_DATABASE_URL=https://your-project-id-default-rtdb.firebaseio.com
VITE_FIREBASE_PROJECT_ID=your-project-id
VITE_FIREBASE_STORAGE_BUCKET=your-storage-bucket
VITE_FIREBASE_MESSAGING_SENDER_ID=your-sender-id
VITE_FIREBASE_APP_ID=your-app-id
```

**Important:** Make sure to add the `VITE_FIREBASE_DATABASE_URL` line with your actual database URL from Step 2.

You can find all these values in your Firebase project settings:
1. Go to Project Settings (gear icon next to Project Overview)
2. Scroll down to "Your apps" section
3. Select your web app or create a new one
4. Copy the config values

## Step 4: Configure Security Rules

### Development/Testing Rules

For development and testing, you can use permissive rules (⚠️ **NOT for production**):

1. In the Firebase Console, go to **Realtime Database** > **Rules** tab
2. Replace the rules with:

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

3. Click **Publish**

### Production Rules (Recommended)

For production, use more restrictive rules with authentication:

```json
{
  "rules": {
    "rooms": {
      "$roomCode": {
        ".read": "data.exists()",
        ".write": "data.exists() || !data.exists()",
        "players": {
          "$playerId": {
            ".write": "!data.exists() || data.child('name').exists()",
            ".validate": "newData.hasChildren(['name', 'isAdmin', 'joinedAt'])"
          }
        },
        "settings": {
          ".write": "root.child('rooms').child($roomCode).child('adminId').val() === data.parent().child('adminId').val()"
        }
      }
    },
    "temp": {
      ".read": false,
      ".write": true
    }
  }
}
```

**Note:** The `temp` node is used only to generate unique player IDs using Firebase's `push()` method. It should never store actual data.

## Step 5: Install Dependencies and Run

If you haven't already installed the dependencies:

```bash
cd lobo-game
npm install
```

Start the development server:

```bash
npm run dev
```

## Step 6: Test the Setup

1. Open the app in your browser (usually http://localhost:5173)
2. Create a room with your name
3. Copy the invite link or scan the QR code
4. Open the link in a different browser or incognito window
5. Join the room with a different name
6. Verify that both players see each other in the waiting room in real-time

## Data Structure

The Firebase Realtime Database stores rooms under the `/rooms` node with the following structure:

```
rooms/
  ├── {roomCode}/
  │   ├── roomCode: "1234"
  │   ├── status: "lobby" | "playing"
  │   ├── adminId: "{playerId}"
  │   ├── createdAt: 1234567890000
  │   ├── players/
  │   │   ├── {playerId}/
  │   │   │   ├── name: "Player Name"
  │   │   │   ├── isAdmin: true | false
  │   │   │   ├── joinedAt: 1234567890000
  │   │   │   ├── role: "werewolf" | "villager" | ...
  │   │   │   ├── isAlive: true | false
  │   │   │   └── hasVoted: true | false
  │   ├── settings/
  │   │   ├── language: "en"
  │   │   ├── werewolfCount: 2
  │   │   ├── enabledRoles: [...]
  │   │   ├── voteAssistance: true
  │   │   └── narratorEnabled: false
  │   ├── phase: "waiting" | "night" | "day" | "voting" | "finished"
  │   ├── round: 0
  │   └── votes: [...]
```

## Troubleshooting

### Error: "Failed to create room" or "Failed to join room"

- Check that your `.env.local` file has the correct `VITE_FIREBASE_DATABASE_URL`
- Verify that the Realtime Database is enabled in your Firebase project
- Check the browser console for more detailed error messages
- Ensure your security rules allow read/write access

### Players not seeing real-time updates

- Verify that the Firebase Realtime Database is enabled (not just Firestore)
- Check that you're using the correct database URL
- Ensure both players are looking at the same room code
- Check the browser console for connection errors

### "Permission denied" errors

- Update your security rules in the Firebase Console
- For testing, use the permissive rules provided above
- For production, implement proper authentication and authorization

## Security Best Practices

1. **Never use permissive rules in production** - Always require authentication
2. **Validate data structure** - Use `.validate` rules to ensure data integrity
3. **Rate limiting** - Implement rate limiting to prevent abuse
4. **Clean up old rooms** - Set up Cloud Functions to automatically delete old/abandoned rooms
5. **Secure the temp node** - The `temp` node should only allow writes and should be periodically cleaned

## Additional Resources

- [Firebase Realtime Database Documentation](https://firebase.google.com/docs/database)
- [Firebase Security Rules Guide](https://firebase.google.com/docs/database/security)
- [Firebase Best Practices](https://firebase.google.com/docs/database/usage/best-practices)
