// Narrator utility using Web Speech API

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

// Pre-defined narrator scripts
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
  }

  speak(text: string): Promise<void> {
    return new Promise((resolve, reject) => {
      if (!this.synth || !this.isEnabled) {
        resolve();
        return;
      }

      this.synth.cancel(); // Cancel any ongoing speech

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
    const script = NARRATOR_SCRIPTS[event];
    if (script) {
      await this.speak(script);
    }
  }

  async announcePlayerDeath(playerName: string): Promise<void> {
    await this.speak(`${playerName} has been killed by the werewolves.`);
  }

  async announcePlayerExile(playerName: string): Promise<void> {
    await this.speak(`The village has decided. ${playerName} has been exiled from the village.`);
  }

  async announceVoteResult(playerName: string, voteCount: number): Promise<void> {
    await this.speak(`${playerName} received ${voteCount} votes.`);
  }

  async announcePlayerRole(playerName: string, roleName: string): Promise<void> {
    await this.speak(`${playerName}, your role is: ${roleName}.`);
  }

  async announceCustom(text: string): Promise<void> {
    await this.speak(text);
  }
}

// Singleton instance
export const narrator = new NarratorService();
