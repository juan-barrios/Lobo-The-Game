// Narrator utility using Web Speech API and Audio files

// Import audio files
import nightFallsAudio from '../audio/night_falls.mp3';
import villageWakesAudio from '../audio/village_wakes.mp3';
import werewolvesWakeAudio from '../audio/werewolves_wake.mp3';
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

export type NarratorEvent =
  | 'night_falls'
  | 'village_wakes'
  | 'werewolves_wake'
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
  | 'lovers_win';

// Map events to audio files
const AUDIO_FILES: Record<NarratorEvent, string> = {
  night_falls: nightFallsAudio,
  village_wakes: villageWakesAudio,
  werewolves_wake: werewolvesWakeAudio,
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
};

// Fallback scripts for TTS (used if audio fails or for parts without audio)
const NARRATOR_SCRIPTS: Record<NarratorEvent, string> = {
  night_falls: 'Night falls over the village. Everyone, close your eyes and go to sleep.',
  village_wakes: 'The sun rises over the village. Everyone, wake up and open your eyes.',
  werewolves_wake: 'Werewolves, wake up and open your eyes. Look at each other and decide who will be your victim tonight.',
  werewolves_sleep: 'Werewolves, close your eyes and go back to sleep.',
  seer_wakes: 'Seer, wake up and open your eyes. Point to someone whose identity you wish to know.',
  seer_sleeps: 'Seer, close your eyes and go back to sleep.',
  witch_wakes: 'Witch, wake up. I will show you who the werewolves attacked. Do you wish to use one of your potions?',
  witch_sleeps: 'Witch, close your eyes and go back to sleep.',
  cupid_wakes: 'Cupid, wake up and open your eyes. Choose two players to become lovers.',
  cupid_sleeps: 'Cupid, close your eyes and go back to sleep.',
  voting_starts: 'It is time to vote. Point to the person you wish to exile from the village.',
  voting_ends: 'The voting has ended. Let us count the votes.',
  player_killed: 'Last night, the werewolves claimed a victim.',
  player_exiled: 'The village has spoken. This player has been exiled.',
  werewolves_win: 'The werewolves have won! They have eliminated all the villagers.',
  villagers_win: 'The villagers have won! All werewolves have been eliminated.',
  lovers_win: 'The lovers have won! They are the only survivors.',
};

class NarratorService {
  private synth: SpeechSynthesis | null = null;
  private isEnabled: boolean = false;
  private voice: SpeechSynthesisVoice | null = null;
  private currentAudio: HTMLAudioElement | null = null;

  constructor() {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      this.synth = window.speechSynthesis;
      this.loadVoice();
    }
  }

  private loadVoice() {
    if (!this.synth) return;
    
    const voices = this.synth.getVoices();
    // Prefer English voices, with preference for deeper/dramatic ones
    this.voice = voices.find(v => v.lang.startsWith('en') && v.name.includes('Male')) 
      ?? voices.find(v => v.lang.startsWith('en'))
      ?? voices[0];
    
    // Voices might load asynchronously
    if (voices.length === 0) {
      this.synth.onvoiceschanged = () => {
        const loadedVoices = this.synth?.getVoices() ?? [];
        this.voice = loadedVoices.find(v => v.lang.startsWith('en') && v.name.includes('Male'))
          ?? loadedVoices.find(v => v.lang.startsWith('en'))
          ?? loadedVoices[0];
      };
    }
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
    if (this.synth) {
      this.synth.cancel();
    }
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

      // Stop any existing audio or speech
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
        // If audio fails, resolve anyway so we might fallback or continue
        resolve();
      };

      audio.play().catch(err => {
        console.error("Audio play failed (autoplay policy?):", err);
        resolve();
      });
    });
  }

  speak(text: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.synth || !this.isEnabled) {
        resolve();
        return;
      }

      // Stop any audio before speaking (though we usually wait for it)
      if (this.currentAudio) {
        this.currentAudio.pause();
        this.currentAudio = null;
      }
      this.synth.cancel();

      const utterance = new SpeechSynthesisUtterance(text);
      utterance.voice = this.voice;
      utterance.rate = 0.85; // Slightly slower for dramatic effect
      utterance.pitch = 0.9; // Slightly lower pitch
      utterance.volume = 1;

      utterance.onend = () => resolve();
      utterance.onerror = (event) => reject(event.error);

      this.synth.speak(utterance);
    });
  }

  async announce(event: NarratorEvent): Promise<void> {
    const audioSrc = AUDIO_FILES[event];
    if (audioSrc) {
      await this.playAudio(audioSrc);
    } else {
      // Fallback to TTS if no audio file
      const script = NARRATOR_SCRIPTS[event];
      if (script) {
        await this.speak(script);
      }
    }
  }

  // Modified: Plays generic audio first, then speaks the name
  async announcePlayerDeath(playerName: string): Promise<void> {
    // 1. Play 'player_killed' audio
    if (AUDIO_FILES.player_killed) {
      await this.playAudio(AUDIO_FILES.player_killed);
    }
    // 2. Speak the player's name
    await this.speak(playerName);
  }

  // Modified: Plays generic audio first, then speaks the name
  async announcePlayerExile(playerName: string): Promise<void> {
    // 1. Play 'player_exiled' audio
    if (AUDIO_FILES.player_exiled) {
      await this.playAudio(AUDIO_FILES.player_exiled);
    }
    // 2. Speak the player's name
    await this.speak(playerName);
  }

  async announceVoteResult(playerName: string, voteCount: number): Promise<void> {
    await this.speak(`${playerName} received ${voteCount} votes.`);
  }

  async announceCustom(text: string): Promise<void> {
    await this.speak(text);
  }
}

// Singleton instance
export const narrator = new NarratorService();
