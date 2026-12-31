/**
 * Modular local TTS adapter (zero cloud/LLM dependency).
 * Simulation logic NEVER depends on TTS output; audio synthesis is purely a
 * presentation layer over SemanticMessage -> Language Realization.
 */

export type TtsLanguage = 'ru' | 'en' | string;

export type TtsEmotionTone =
  | 'neutral'
  | 'calm'
  | 'alarmed'
  | 'angry'
  | 'fearful'
  | 'warm'
  | 'skeptical'
  | 'secretive'
  | 'triumphant'
  | 'weary'
  | 'joyful'
  | 'mocking'
  | 'sad'
  | 'anxious'
  | 'excited'
  | 'tender';

export type TtsSpeechStyle =
  | 'whisper'
  | 'quiet'
  | 'normal'
  | 'loud'
  | 'shout'
  | 'small_group'
  | 'public_address'
  | 'battle_cry';

export interface TtsSpeakRequest {
  speakerId: string;
  text: string;
  lang?: TtsLanguage;
  pitch?: number;
  rate?: number;
  volume?: number; // 0..1 after distance attenuation
  timbre?: number; // 0.7..1.3 deterministic speaker voice timbre
  emotion?: TtsEmotionTone;
  hesolEmotion?: string;
  style?: TtsSpeechStyle;
  priority?: 'low' | 'normal' | 'urgent';
  interruptCurrent?: boolean;
  pauseHintMs?: number;
  speakerPos?: { x: number; z: number };
  listenerPos?: { x: number; z: number };
  maxHearingRadius?: number;
  cacheKey?: string;
}

export interface TtsSpeakResult {
  spoken: boolean;
  cached: boolean;
  providerName: string;
  effectiveVolume?: number;
  effectivePitch?: number;
  effectiveRate?: number;
  reason?: string;
}

export interface LocalTtsProvider {
  readonly name: string;
  isAvailable(): boolean;
  speak(req: TtsSpeakRequest): TtsSpeakResult;
  cancel(): void;
}

export function computeTtsProsody(req: TtsSpeakRequest): { pitch: number; rate: number; volume: number } {
  let pitch = (req.pitch ?? 1.0) * (req.timbre ?? 1.0);
  let rate = req.rate ?? 1.0;
  let volume = req.volume ?? 0.9;

  // Spatial distance attenuation when listener & speaker positions are supplied
  if (req.speakerPos && req.listenerPos) {
    const dist = Math.hypot(req.speakerPos.x - req.listenerPos.x, req.speakerPos.z - req.listenerPos.z);
    const maxR = Math.max(4, req.maxHearingRadius ?? 28);
    const spatialAtten = 1 / (1 + Math.pow(dist / (maxR * 0.55), 1.8));
    volume *= spatialAtten;
  }

  // Prosody by acoustic style
  if (req.style === 'whisper') {
    volume *= 0.45;
    rate *= 0.9;
  } else if (req.style === 'quiet') {
    volume *= 0.65;
  } else if (req.style === 'loud' || req.style === 'public_address') {
    volume = Math.min(1, volume * 1.1);
    rate *= 0.96;
  } else if (req.style === 'shout' || req.style === 'battle_cry') {
    volume = Math.min(1, Math.max(0.25, volume * 1.2));
    pitch *= 1.12;
    rate *= 1.12;
  }

  // Emotional prosody modulation (both EmotionTone and HESOL emotion labels)
  const emo = (req.hesolEmotion ?? req.emotion ?? 'neutral').toLowerCase();
  if (emo === 'alarmed' || emo === 'fearful' || emo === 'fear' || emo === 'panic' || emo === 'anxious' || emo === 'anxiety') {
    pitch *= 1.09;
    rate *= 1.12;
  } else if (emo === 'angry' || emo === 'anger' || emo === 'irritation' || emo === 'resentment') {
    pitch *= 0.91;
    rate *= 1.08;
    volume = Math.min(1, volume * 1.08);
  } else if (emo === 'weary' || emo === 'sad' || emo === 'sadness' || emo === 'grief' || emo === 'apathy' || emo === 'exhaustion') {
    pitch *= 0.88;
    rate *= 0.84;
    volume *= 0.86;
  } else if (emo === 'joyful' || emo === 'joy' || emo === 'delight' || emo === 'euphoria' || emo === 'excited' || emo === 'excitement') {
    pitch *= 1.07;
    rate *= 1.06;
  } else if (emo === 'warm' || emo === 'tender' || emo === 'tenderness' || emo === 'love' || emo === 'affection') {
    pitch *= 1.03;
    rate *= 0.95;
  } else if (emo === 'mocking' || emo === 'amusement' || emo === 'contempt') {
    pitch *= 1.05;
    rate *= 1.04;
  } else if (emo === 'triumphant' || emo === 'pride' || emo === 'inspiration') {
    pitch *= 1.04;
    volume = Math.min(1, volume * 1.05);
  }

  return {
    pitch: Math.max(0.5, Math.min(2.0, pitch)),
    rate: Math.max(0.55, Math.min(1.8, rate)),
    volume: Math.max(0.03, Math.min(1.0, volume)),
  };
}

class NoopTtsProvider implements LocalTtsProvider {
  readonly name = 'noop-local';
  isAvailable(): boolean {
    return false;
  }
  speak(req: TtsSpeakRequest): TtsSpeakResult {
    const p = computeTtsProsody(req);
    return {
      spoken: false,
      cached: false,
      providerName: this.name,
      effectiveVolume: p.volume,
      effectivePitch: p.pitch,
      effectiveRate: p.rate,
      reason: 'unavailable',
    };
  }
  cancel(): void {
    // no-op
  }
}

class WebSpeechTtsProvider implements LocalTtsProvider {
  readonly name = 'web-speech-local';
  private activeCount = 0;
  private maxConcurrent = 1;

  isAvailable(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';
  }

  private resolveVoice(lang: string, speakerId: string): SpeechSynthesisVoice | undefined {
    try {
      const voices = window.speechSynthesis.getVoices?.() ?? [];
      const prefix = lang.toLowerCase().slice(0, 2);
      const matching = voices.filter((v) => v.lang.toLowerCase().startsWith(prefix));
      if (matching.length === 0) return undefined;
      let h = 0;
      for (let i = 0; i < speakerId.length; i++) h = (h * 31 + speakerId.charCodeAt(i)) >>> 0;
      return matching[h % matching.length];
    } catch {
      return undefined;
    }
  }

  speak(req: TtsSpeakRequest): TtsSpeakResult {
    const prosody = computeTtsProsody(req);
    if (!this.isAvailable()) {
      return {
        spoken: false,
        cached: false,
        providerName: this.name,
        effectiveVolume: prosody.volume,
        effectivePitch: prosody.pitch,
        effectiveRate: prosody.rate,
        reason: 'no_browser_tts',
      };
    }
    if (this.activeCount >= this.maxConcurrent && req.priority !== 'urgent' && !req.interruptCurrent) {
      return {
        spoken: false,
        cached: false,
        providerName: this.name,
        effectiveVolume: prosody.volume,
        effectivePitch: prosody.pitch,
        effectiveRate: prosody.rate,
        reason: 'concurrency_capped',
      };
    }
    try {
      if (req.priority === 'urgent' || req.interruptCurrent) {
        window.speechSynthesis.cancel();
        this.activeCount = 0;
      }
      const lang = req.lang === 'en' ? 'en-US' : req.lang === 'ru' ? 'ru-RU' : (req.lang ?? 'ru-RU');
      const utt = new SpeechSynthesisUtterance(req.text);
      utt.lang = lang;

      const voice = this.resolveVoice(lang, req.speakerId);
      if (voice) utt.voice = voice;

      utt.pitch = prosody.pitch;
      utt.rate = prosody.rate;
      utt.volume = prosody.volume;

      this.activeCount += 1;
      utt.onend = () => {
        this.activeCount = Math.max(0, this.activeCount - 1);
      };
      utt.onerror = () => {
        this.activeCount = Math.max(0, this.activeCount - 1);
      };

      window.speechSynthesis.speak(utt);
      return {
        spoken: true,
        cached: false,
        providerName: this.name,
        effectiveVolume: prosody.volume,
        effectivePitch: prosody.pitch,
        effectiveRate: prosody.rate,
      };
    } catch {
      this.activeCount = Math.max(0, this.activeCount - 1);
      return { spoken: false, cached: false, providerName: this.name, reason: 'synthesis_error' };
    }
  }

  cancel(): void {
    if (!this.isAvailable()) return;
    try {
      window.speechSynthesis.cancel();
      this.activeCount = 0;
    } catch {
      // ignore
    }
  }
}

export interface LocalTtsStats {
  totalRequests: number;
  spokenCount: number;
  cacheHits: number;
  suppressedCount: number;
  interruptionsCount: number;
  providerName: string;
}

export class LocalTtsAdapter {
  private provider: LocalTtsProvider;
  private muted = false;
  private cache = new Map<string, { text: string; lang: string; lastUsedMs: number; hits: number }>();
  private maxCacheEntries = 180;
  private lastSpokenAtMs = 0;
  private minGapMs = 650;
  private stats: LocalTtsStats;

  constructor(provider?: LocalTtsProvider) {
    this.provider = provider ?? (typeof window !== 'undefined' ? new WebSpeechTtsProvider() : new NoopTtsProvider());
    this.stats = {
      totalRequests: 0,
      spokenCount: 0,
      cacheHits: 0,
      suppressedCount: 0,
      interruptionsCount: 0,
      providerName: this.provider.name,
    };
  }

  setProvider(provider: LocalTtsProvider): void {
    this.provider.cancel();
    this.provider = provider;
    this.stats.providerName = provider.name;
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.provider.cancel();
  }

  getStats(): LocalTtsStats {
    return { ...this.stats };
  }

  speak(req: TtsSpeakRequest): TtsSpeakResult {
    this.stats.totalRequests += 1;
    const text = req.text?.trim() ?? '';
    if (!text) {
      this.stats.suppressedCount += 1;
      return { spoken: false, cached: false, providerName: this.provider.name, reason: 'empty' };
    }
    if (this.muted) {
      this.stats.suppressedCount += 1;
      return { spoken: false, cached: false, providerName: this.provider.name, reason: 'muted' };
    }

    const now = Date.now();
    const isInterrupt = req.priority === 'urgent' || Boolean(req.interruptCurrent);
    if (!isInterrupt && now - this.lastSpokenAtMs < this.minGapMs) {
      this.stats.suppressedCount += 1;
      return { spoken: false, cached: false, providerName: this.provider.name, reason: 'rate_limited' };
    }
    if (isInterrupt && now - this.lastSpokenAtMs < this.minGapMs) {
      this.stats.interruptionsCount += 1;
    }

    const lang = req.lang ?? 'ru';
    const key = req.cacheKey ?? `${lang}:${req.style ?? 'normal'}:${req.hesolEmotion ?? req.emotion ?? 'neutral'}:${text.slice(0, 120)}`;
    const cachedEntry = this.cache.get(key);
    let wasCached = false;
    if (cachedEntry) {
      cachedEntry.lastUsedMs = now;
      cachedEntry.hits += 1;
      this.stats.cacheHits += 1;
      wasCached = true;
    } else {
      if (this.cache.size >= this.maxCacheEntries) {
        const oldestKey = this.cache.keys().next().value;
        if (oldestKey) this.cache.delete(oldestKey);
      }
      this.cache.set(key, { text, lang, lastUsedMs: now, hits: 1 });
    }

    const res = this.provider.speak({ ...req, text, lang });
    if (res.spoken) {
      this.stats.spokenCount += 1;
      this.lastSpokenAtMs = now;
    } else {
      this.stats.suppressedCount += 1;
    }
    return { ...res, cached: wasCached };
  }

  cancel(): void {
    this.provider.cancel();
  }
}

export const localTts = new LocalTtsAdapter();
export { NoopTtsProvider, WebSpeechTtsProvider };
