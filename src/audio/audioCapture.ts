import { APP_CONFIG } from '../config/appConfig';

export interface UtteranceResult {
  audioBase64: string;
  mimeType: string;
  durationMs: number;
}

export interface AudioCaptureCallbacks {
  onVolumeChange?: (level: number) => void;
  onSpeechStart?: () => void;
  onUtteranceReady: (utterance: UtteranceResult) => void;
  onError?: (error: Error) => void;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

function pickSupportedMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return '';
}

/**
 * Continuous microphone capture with local Voice Activity Detection (VAD)
 * and echo-gate protection so the app never hears its own speaker output.
 */
export class AudioCaptureController {
  private stream: MediaStream | null = null;
  private audioContext: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private dataArray: Float32Array<ArrayBuffer> | null = null;
  private pollTimer: number | null = null;

  private mediaRecorder: MediaRecorder | null = null;
  private recordedChunks: Blob[] = [];
  private isSpeaking = false;
  private speechStartAt = 0;
  private lastVoiceAt = 0;
  private isActive = false;
  private isEchoGated = false;
  private echoReleaseAt = 0;
  private smoothedVolume = 0;
  private mimeType = '';
  private callbacks: AudioCaptureCallbacks;

  constructor(callbacks: AudioCaptureCallbacks) {
    this.callbacks = callbacks;
  }

  public async start(): Promise<void> {
    if (this.isActive) return;

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Este navegador não oferece suporte ao microfone.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });

    this.stream = stream;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.audioContext = new AudioCtx();
    if (this.audioContext.state === 'suspended') {
      await this.audioContext.resume();
    }

    this.sourceNode = this.audioContext.createMediaStreamSource(stream);
    this.analyser = this.audioContext.createAnalyser();
    this.analyser.fftSize = 512;
    this.analyser.smoothingTimeConstant = 0.2;
    this.sourceNode.connect(this.analyser);

    this.dataArray = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
    this.mimeType = pickSupportedMimeType();
    this.isActive = true;
    this.isEchoGated = false;
    this.isSpeaking = false;

    this.pollTimer = window.setInterval(() => this.sampleLevel(), APP_CONFIG.vad.sampleIntervalMs);
  }

  /**
   * Pause/resume VAD while the character is speaking to prevent acoustic feedback loops.
   */
  public setEchoGate(gated: boolean): void {
    this.isEchoGated = gated;
    if (gated) {
      this.abortCurrentRecording();
      this.smoothedVolume = 0;
      this.callbacks.onVolumeChange?.(0);
    } else {
      // Wait briefly after speaker playback ends so room echo fades before listening again
      this.echoReleaseAt = performance.now() + APP_CONFIG.vad.postSpeechEchoGuardMs;
    }
  }

  public stop(): void {
    this.isActive = false;
    this.isEchoGated = false;
    this.abortCurrentRecording();

    if (this.pollTimer !== null) {
      window.clearInterval(this.pollTimer);
      this.pollTimer = null;
    }

    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    this.analyser = null;
    this.dataArray = null;

    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }

    if (this.stream) {
      this.stream.getTracks().forEach((track) => track.stop());
      this.stream = null;
    }

    this.smoothedVolume = 0;
    this.callbacks.onVolumeChange?.(0);
  }

  private sampleLevel(): void {
    if (!this.isActive || !this.analyser || !this.dataArray) return;

    const now = performance.now();
    if (this.isEchoGated || now < this.echoReleaseAt) {
      this.smoothedVolume *= 0.7;
      this.callbacks.onVolumeChange?.(this.smoothedVolume);
      return;
    }

    this.analyser.getFloatTimeDomainData(this.dataArray);
    let sumSq = 0;
    for (let i = 0; i < this.dataArray.length; i++) {
      const sample = this.dataArray[i];
      sumSq += sample * sample;
    }
    const rms = Math.sqrt(sumSq / this.dataArray.length);
    const normalized = Math.min(1, rms * 6.5);
    this.smoothedVolume = this.smoothedVolume * 0.62 + normalized * 0.38;
    this.callbacks.onVolumeChange?.(this.smoothedVolume);

    const { speechThreshold, silenceDurationMs, maxUtteranceDurationMs } = APP_CONFIG.vad;

    if (rms >= speechThreshold) {
      this.lastVoiceAt = now;
      if (!this.isSpeaking) {
        this.isSpeaking = true;
        this.speechStartAt = now;
        this.startSegmentRecording();
        this.callbacks.onSpeechStart?.();
      }
    }

    if (this.isSpeaking) {
      const silenceElapsed = now - this.lastVoiceAt;
      const totalElapsed = now - this.speechStartAt;
      if (silenceElapsed >= silenceDurationMs || totalElapsed >= maxUtteranceDurationMs) {
        this.finalizeSegmentRecording(totalElapsed);
      }
    }
  }

  private startSegmentRecording(): void {
    if (!this.stream || this.mediaRecorder) return;
    this.recordedChunks = [];
    try {
      const recorder = this.mimeType
        ? new MediaRecorder(this.stream, { mimeType: this.mimeType })
        : new MediaRecorder(this.stream);
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          this.recordedChunks.push(event.data);
        }
      };
      recorder.start(120);
      this.mediaRecorder = recorder;
    } catch (err) {
      this.isSpeaking = false;
      this.callbacks.onError?.(err instanceof Error ? err : new Error('Erro ao gravar áudio.'));
    }
  }

  private finalizeSegmentRecording(durationMs: number): void {
    const recorder = this.mediaRecorder;
    this.isSpeaking = false;
    this.mediaRecorder = null;

    if (!recorder) return;

    const minDuration = APP_CONFIG.vad.minSpeechDurationMs;
    const chunks = this.recordedChunks;
    this.recordedChunks = [];

    recorder.onstop = async () => {
      if (durationMs < minDuration || chunks.length === 0 || !this.isActive || this.isEchoGated) {
        return;
      }
      try {
        const mimeType = recorder.mimeType || this.mimeType || 'audio/webm';
        const blob = new Blob(chunks, { type: mimeType });
        if (blob.size < 1200) return;
        const buffer = await blob.arrayBuffer();
        const audioBase64 = arrayBufferToBase64(buffer);
        this.callbacks.onUtteranceReady({
          audioBase64,
          mimeType,
          durationMs,
        });
      } catch (err) {
        this.callbacks.onError?.(err instanceof Error ? err : new Error('Erro ao processar gravação.'));
      }
    };

    try {
      if (recorder.state !== 'inactive') {
        recorder.stop();
      }
    } catch {
      // Recorder may already be closed during rapid end-session transitions
    }
  }

  private abortCurrentRecording(): void {
    this.isSpeaking = false;
    const recorder = this.mediaRecorder;
    this.mediaRecorder = null;
    this.recordedChunks = [];
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      try {
        recorder.stop();
      } catch {
        // Safe cleanup
      }
    }
  }
}
