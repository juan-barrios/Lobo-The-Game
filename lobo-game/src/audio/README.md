# Narrator Audio Files

This directory is reserved for pre-recorded narrator audio files.

## File Naming Convention

Audio files should be named according to the game event they represent:

- `night_falls.mp3` - Played when night phase begins
- `village_wakes.mp3` - Played when day phase begins
- `werewolves_wake.mp3` - Played when it's time for werewolves to act
- `werewolves_sleep.mp3` - Played when werewolves finish their turn
- `seer_wakes.mp3` - Played when it's the seer's turn
- `witch_wakes.mp3` - Played when it's the witch's turn
- `voting_starts.mp3` - Played when voting begins
- `voting_ends.mp3` - Played when voting concludes

## Dynamic Narration

For dynamic announcements (player names, vote counts, etc.), the Web Speech API is used.
See `src/utils/narrator.ts` for the implementation.
