# Lobo - Los Hombres Lobo de Castronegro

A multiplayer social deduction game built with React, TypeScript, and Firebase.

## Quick Start

### Prerequisites

- Node.js (v18 or higher)
- Firebase project with Realtime Database enabled

### Setup

1. **Clone the repository**
   ```bash
   git clone https://github.com/juan-barrios/Lobo-The-Game.git
   cd Lobo-The-Game/lobo-game
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure Firebase**
   
   Copy the example environment file and fill in your Firebase credentials:
   ```bash
   cp .env.local.example .env.local
   ```
   
   Edit `.env.local` with your Firebase project credentials. See [Firebase Realtime Database Setup Guide](./docs/FIREBASE_REALTIME_DATABASE_SETUP.md) for detailed instructions.

4. **Run the development server**
   ```bash
   npm run dev
   ```

5. **Open the app**
   
   Navigate to `http://localhost:5173` in your browser.

## Features

- **Real-time Multiplayer**: Players join rooms using room codes, invite links, or QR codes
- **Multiple Roles**: Werewolves, Villagers, Seer, Witch, Hunter, Cupid, and more
- **Interactive Gameplay**: Night and day phases with voting and special role actions
- **Mobile Friendly**: Responsive design works on all devices
- **QR Code Sharing**: Easy room joining via QR code scanning

## Documentation

- [Firebase Realtime Database Setup](./docs/FIREBASE_REALTIME_DATABASE_SETUP.md) - Complete guide to set up Firebase
- [Joining Process](./docs/joining-process.md) - How the multiplayer room system works
- [Game Rules](./docs/LOBO_GAME_RULES.md) - Complete rules of the game

## Project Structure

```
lobo-game/
├── src/
│   ├── components/     # Reusable UI components
│   ├── context/        # React context providers
│   ├── hooks/          # Custom React hooks
│   ├── pages/          # Page components
│   ├── types/          # TypeScript type definitions
│   ├── utils/          # Utility functions
│   └── firebase.ts     # Firebase configuration
├── docs/               # Documentation
└── public/             # Static assets
```

## Building for Production

```bash
npm run build
```

The built files will be in the `dist` directory.

## Development

### Linting

```bash
npm run lint
```

### Type Checking

```bash
npm run build
```

## Contributing

Contributions are welcome! Please feel free to submit a Pull Request.

## License

This project is open source and available under the MIT License.

---

# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) (or [oxc](https://oxc.rs) when used in [rolldown-vite](https://vite.dev/guide/rolldown)) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## React Compiler

The React Compiler is currently not compatible with SWC. See [this issue](https://github.com/vitejs/vite-plugin-react/issues/428) for tracking the progress.

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```

You can also install [eslint-plugin-react-x](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://github.com/Rel1cx/eslint-react/tree/main/packages/plugins/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])
```
