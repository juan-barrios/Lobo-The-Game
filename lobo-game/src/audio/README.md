# Narrator audio assets

All implemented `NarratorEvent` values have a matching lowercase snake-case MP3 in this directory. Examples are `night_falls.mp3`, `werewolves_wake.mp3`, `seer_wakes.mp3`, `vote_tie_revote.mp3`, `sheriff_elected.mp3`, and `lovers_win.mp3`. Event names and imports are defined in `src/utils/narrator.ts`.

Vite emits these as separate hashed assets; they are not embedded in the main JavaScript chunk. Playback occurs only on the host device when narration is enabled. Starting a new announcement stops the previous audio. Browser autoplay rejection and media errors are logged and resolved without blocking phase controls. Text-to-speech and dynamic player-name narration are disabled.

When adding an event, add the MP3, import it, extend `NarratorEvent`, update `AUDIO_FILES`, and verify both `npm run build` and autoplay-blocked behavior. Do not rename an existing file without updating its import.
