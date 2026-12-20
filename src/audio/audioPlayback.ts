export interface AudioPlaybackCallbacks {
  onAmplitudeChange?: (level: number) => void;
  onEnd?: () => void;
  onError?: (error: Error) => void;
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

/**
 * Plays synthesized WAV audio or browser SpeechSynthesis fallback (demo mode),
 * streaming real-time loudness amplitude (0..1) to drive 3D mouth lip-sync.
 */
export class AudioPlaybackController {
  private audioEl: HTMLAudioElement | null = null;
  private audioUrl: string | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private dataArray: Float32Array<ArrayBuffer> | null = null;
  private rafId: number | null = null;
  private syntheticTimer: number | null = null;
  private smoothedLevel = 0;
  private isPlaying = false;
  private callbacks: AudioPlaybackCallbacks;

  constructor(callbacks: AudioPlaybackCallbacks = {}) {
    this.callbacks = callbacks;
  }

  public getAmplitude(): number {
    return this.smoothedLevel;
  }

  public async playBase64Audio(base64: string, mimeType = 'audio/wav'): Promise<void> {
    this.stop();

    const blob = base64ToBlob(base64, mimeType);
    const url = URL.createObjectURL(blob);
    this.audioUrl = url;

    const audio = new Audio(url);
    audio.preload = 'auto';
    this.audioEl = audio;
    this.isPlaying = true;

    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!this.audioContext) {
        this.audioContext = new AudioCtx();
      }
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume();
      }
      this.sourceNode = this.audioContext.createMediaElementSource(audio);
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.25;
      this.sourceNode.connect(this.analyser);
      this.analyser.connect(this.audioContext.destination);
      this.dataArray = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
    } catch {
      // Fallback: still play audio cleanly even if Web Audio routing is restricted
      this.analyser = null;
      this.dataArray = null;
    }

    return new Promise<void>((resolve) => {
      let settled = false;
      const finish = (err?: Error) => {
        if (settled) return;
        settled = true;
        this.stop();
        if (err) {
          this.callbacks.onError?.(err);
        } else {
          this.callbacks.onEnd?.();
        }
        resolve();
      };

      audio.onended = () => finish();
      audio.onerror = () => finish(new Error('Não foi possível reproduzir o áudio da resposta.'));

      audio
        .play()
        .then(() => {
          this.startMeterLoop();
        })
        .catch(() => {
          // If autoplay is blocked, fall back gracefully to timed finish with caption visible
          finish(new Error('Reprodução de áudio bloqueada pelo navegador.'));
        });
    });
  }

  /**
   * Used strictly in Demo Mode when server TTS is unavailable or not configured.
   * Uses browser pt-BR SpeechSynthesis when available, plus smooth lip-sync cadence.
   */
  public async playDemoSpeech(text: string): Promise<void> {
    this.stop();
    this.isPlaying = true;

    const durationFallbackMs = Math.min(7200, Math.max(2600, text.length * 68));
    let startAt = performance.now();

    const startCadence = () => {
      if (this.syntheticTimer !== null) return;
      startAt = performance.now();
      this.syntheticTimer = window.setInterval(() => {
        if (!this.isPlaying) return;
        const t = (performance.now() - startAt) * 0.001;
        // Natural syllable-like envelope for believable demonstrative lip-sync
        const wave =
          Math.max(0, Math.sin(t * 11.2) * 0.55 + Math.sin(t * 17.7 + 0.8) * 0.3 + 0.25);
        const pauseGate = Math.sin(t * 2.4) > -0.68 ? 1 : 0.12;
        this.smoothedLevel = this.smoothedLevel * 0.5 + wave * pauseGate * 0.5;
        this.callbacks.onAmplitudeChange?.(this.smoothedLevel);
      }, 45);
    };

    const hasSynth = typeof window !== 'undefined' && 'speechSynthesis' in window;
    if (!hasSynth) {
      startCadence();
      return new Promise<void>((resolve) => {
        window.setTimeout(() => {
          if (this.isPlaying) {
            this.stop();
            this.callbacks.onEnd?.();
          }
          resolve();
        }, durationFallbackMs);
      });
    }

    return new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        this.stop();
        this.callbacks.onEnd?.();
        resolve();
      };

      const safetyTimer = window.setTimeout(finish, durationFallbackMs + 2500);

      try {
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'pt-BR';
        utterance.rate = 0.96;
        utterance.pitch = 1.12;

        const voices = window.speechSynthesis.getVoices();
        const ptVoice =
          voices.find((v) => v.lang.toLowerCase().startsWith('pt-br')) ||
          voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
        if (ptVoice) utterance.voice = ptVoice;

        utterance.onstart = () => startCadence();
        utterance.onend = () => finish();
        utterance.onerror = () => finish();

        startCadence();
        window.speechSynthesis.speak(utterance);
      } catch {
        startCadence();
        window.setTimeout(finish, durationFallbackMs);
      }
    });
  }

  public stop(): void {
    this.isPlaying = false;

    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    if (this.syntheticTimer !== null) {
      window.clearInterval(this.syntheticTimer);
      this.syntheticTimer = null;
    }

    if (this.sourceNode) {
      try {
        this.sourceNode.disconnect();
      } catch {
        // Ignore already disconnected node
      }
      this.sourceNode = null;
    }
    this.analyser = null;
    this.dataArray = null;

    if (this.audioEl) {
      this.audioEl.onended = null;
      this.audioEl.onerror = null;
      this.audioEl.pause();
      this.audioEl.src = '';
      this.audioEl = null;
    }

    if (this.audioUrl) {
      URL.revokeObjectURL(this.audioUrl);
      this.audioUrl = null;
    }

    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Safe cleanup
      }
    }

    this.smoothedLevel = 0;
    this.callbacks.onAmplitudeChange?.(0);
  }

  public dispose(): void {
    this.stop();
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
  }

  private startMeterLoop(): void {
    const startAt = performance.now();
    const tick = () => {
      if (!this.isPlaying) return;

      let target = 0;
      if (this.analyser && this.dataArray) {
        this.analyser.getFloatTimeDomainData(this.dataArray);
        let sumSq = 0;
        for (let i = 0; i < this.dataArray.length; i++) {
          const s = this.dataArray[i];
          sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / this.dataArray.length);
        target = Math.min(1, rms * 5.2);
      } else {
        const t = (performance.now() - startAt) * 0.001;
        target = Math.max(0, Math.sin(t * 10.5) * 0.5 + 0.35);
      }

      this.smoothedLevel = this.smoothedLevel * 0.52 + target * 0.48;
      this.callbacks.onAmplitudeChange?.(this.smoothedLevel);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }
}
