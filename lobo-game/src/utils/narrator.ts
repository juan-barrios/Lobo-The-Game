// Narrator utility using Audio files only (TTS Deactivated)

// Import audio files
import nightFallsAudio from '../audio/night_falls.mp3';
import villageWakesAudio from '../audio/village_wakes.mp3';
import werewolvesWakeAudio from '../audio/werewolves_wake.mp3';
// @ts-expect-error - Audio file might be missing during dev
import werewolvesMeetAudio from '../audio/werewolves_meet.mp3';
import werewolvesSleepAudio from '../audio/werewolves_sleep.mp3';
import seerWakeAudio from '../audio/seer_wakes.mp3';
import seerSleepAudio from '../audio/seer_sleeps.mp3';
import witchWakeAudio from '../audio/witch_wakes.mp3';
import witchSleepAudio from '../audio/witch_sleeps.mp3';
import cupidWakeAudio from '../audio/cupid_wakes.mp3';
import cupidSleepAudio from '../audio/cupid_sleeps.mp3';
import votingStartsAudio from '../audio/voting_starts.mp3';
import votingEndsAudio from '../audio/voting_ends.mp3';
import playerKilledAudio from '../audio/player_killed.mp3';
import playerExiledAudio from '../audio/player_exiled.mp3';
import werewolvesWinAudio from '../audio/werewolves_win.mp3';
import villagersWinAudio from '../audio/villagers_win.mp3';
import loversWinAudio from '../audio/lovers_win.mp3';
import voteTieRevoteAudio from '../audio/vote_tie_revote.mp3';
import voteTieNoExileAudio from '../audio/vote_tie_no_exile.mp3';
// Sheriff audios (missing, but mapped)
import sheriffElectionStartAudio from '../audio/sheriff_election_start.mp3';
import sheriffElectedAudio from '../audio/sheriff_elected.mp3';
import sheriffDiedElectionStartAudio from '../audio/sheriff_died_election_start.mp3';

export type NarratorEvent =
  | 'night_falls'
  | 'village_wakes'
  | 'werewolves_wake'
  | 'werewolves_meet'
  | 'werewolves_sleep'
  | 'seer_wakes'
  | 'seer_sleeps'
  | 'witch_wakes'
  | 'witch_sleeps'
  | 'cupid_wakes'
  | 'cupid_sleeps'
  | 'voting_starts'
  | 'voting_ends'
  | 'player_killed'
  | 'player_exiled'
  | 'werewolves_win'
  | 'villagers_win'
  | 'lovers_win'
  | 'vote_tie_revote'
  | 'vote_tie_no_exile'
  | 'sheriff_election_start'
  | 'sheriff_elected'
  | 'sheriff_died_election_start';

// Map events to audio files
const AUDIO_FILES: Record<NarratorEvent, string | undefined> = {
  night_falls: nightFallsAudio,
  village_wakes: villageWakesAudio,
  werewolves_wake: werewolvesWakeAudio,
  werewolves_meet: werewolvesMeetAudio,
  werewolves_sleep: werewolvesSleepAudio,
  seer_wakes: seerWakeAudio,
  seer_sleeps: seerSleepAudio,
  witch_wakes: witchWakeAudio,
  witch_sleeps: witchSleepAudio,
  cupid_wakes: cupidWakeAudio,
  cupid_sleeps: cupidSleepAudio,
  voting_starts: votingStartsAudio,
  voting_ends: votingEndsAudio,
  player_killed: playerKilledAudio,
  player_exiled: playerExiledAudio,
  werewolves_win: werewolvesWinAudio,
  villagers_win: villagersWinAudio,
  lovers_win: loversWinAudio,
  // These will be undefined until files are added
  vote_tie_revote: voteTieRevoteAudio,
  vote_tie_no_exile: voteTieNoExileAudio,
  sheriff_election_start: sheriffElectionStartAudio,
  sheriff_elected: sheriffElectedAudio,
  sheriff_died_election_start: sheriffDiedElectionStartAudio,
};

class NarratorService {
  private isEnabled: boolean = false;
  private currentAudio: HTMLAudioElement | null = null;

  constructor() {
    // No initialization needed for pure audio
  }

  enable() {
    this.isEnabled = true;
  }

  disable() {
    this.isEnabled = false;
    this.stop();
  }

  isActive(): boolean {
    return this.isEnabled;
  }

  stop() {
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio = null;
    }
  }

  playAudio(src: string): Promise<void> {
    return new Promise((resolve) => {
      if (!this.isEnabled) {
        resolve();
        return;
      }

      // Stop any existing audio
      this.stop();

      const audio = new Audio(src);
      this.currentAudio = audio;

      audio.onended = () => {
        this.currentAudio = null;
        resolve();
      };

      audio.onerror = (e) => {
        this.currentAudio = null;
        console.error("Audio playback error:", e);
        resolve();
      };

      audio.play().catch(err => {
        console.error("Audio play failed (autoplay policy?):", err);
        resolve();
      });
    });
  }

  // TTS method deprecated/deactivated
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  speak(_text: string): Promise<void> {
    return Promise.resolve();
  }

  async announce(event: NarratorEvent): Promise<void> {
    const audioSrc = AUDIO_FILES[event];
    if (audioSrc) {
      await this.playAudio(audioSrc);
    } else {
      console.warn(`Missing audio file for event: ${event}`);
      // No fallback to TTS
    }
  }

  // Plays only generic audio
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async announcePlayerDeath(_playerName: string): Promise<void> {
    if (AUDIO_FILES.player_killed) {
      await this.playAudio(AUDIO_FILES.player_killed);
    }
  }

  // Plays only generic audio
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async announcePlayerExile(_playerName: string): Promise<void> {
    if (AUDIO_FILES.player_exiled) {
      await this.playAudio(AUDIO_FILES.player_exiled);
    }
  }

  // Deactivated
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async announceVoteResult(_playerName: string, _voteCount: number): Promise<void> {
    return Promise.resolve();
  }

  // Deactivated
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async announceCustom(_text: string): Promise<void> {
    return Promise.resolve();
  }
}

// Singleton instance
export const narrator = new NarratorService();
