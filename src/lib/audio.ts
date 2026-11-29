/**
 * Audio handling utility for Myraa Live API Voice stream.
 * Handles:
 * - 16kHz layout sampling for microphone stream.
 * - Raw Little Endian Int16 PCM translation.
 * - 24kHz layout output sampling for model voice playback.
 * - Gapless double-buffer queue scheduler.
 * - Interrupt signal immediate stop.
 * - Input & Output AnalyserNodes for real-time waveform visuals.
 */

export type LiveState = "disconnected" | "connecting" | "listening" | "speaking";

// Downsample Float32 PCM to 16kHz when the browser's AudioContext runs at a higher rate (e.g. 44.1kHz / 48kHz)
function downsampleTo16k(input: Float32Array, fromRate: number): Float32Array {
  if (fromRate === 16000 || fromRate < 16000) return input;
  const ratio = fromRate / 16000;
  const outLen = Math.floor(input.length / ratio);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const idx = i * ratio;
    const i0 = Math.floor(idx);
    const i1 = Math.min(input.length - 1, i0 + 1);
    const frac = idx - i0;
    out[i] = input[i0] * (1 - frac) + input[i1] * frac;
  }
  return out;
}

// PCM Conversion Helper: converts Float32Array [-1.0, 1.0] to signed Int16 Raw PCM Little Endian
function floatTo16BitPCM(input: Float32Array): ArrayBuffer {
  const buffer = new ArrayBuffer(input.length * 2);
  const view = new DataView(buffer);
  let offset = 0;
  for (let i = 0; i < input.length; i++, offset += 2) {
    let s = Math.max(-1, Math.min(1, input[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7FFF, true);
  }
  return buffer;
}

// Float conversion helper: converts signed Int16 array buffer to Float32Array [-1.0, 1.0]
function pcm16ToFloats(uint8Array: Uint8Array): Float32Array {
  const int16 = new Int16Array(
    uint8Array.buffer,
    uint8Array.byteOffset,
    uint8Array.byteLength / 2
  );
  const floats = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    floats[i] = int16[i] / 32768.0;
  }
  return floats;
}

// Convert ArrayBuffer to Base64 String
function base64ArrayBuffer(arrayBuffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(arrayBuffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}

// Convert Base64 string to Uint8Array
function base64ToUint8Array(base64: string): Uint8Array {
  const binaryString = window.atob(base64);
  const len = binaryString.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return bytes;
}

export class MyraaAudioSession {
  private ws: WebSocket | null = null;
  
  // Audios contexts (separate to match exact required sample rates)
  private inputAudioCtx: AudioContext | null = null;
  private outputAudioCtx: AudioContext | null = null;
  
  // Audio sources & processors
  private micStream: MediaStream | null = null;
  private micSourceNode: MediaStreamAudioSourceNode | null = null;
  private micProcessorNode: ScriptProcessorNode | null = null;
  
  // Visualisers
  public inputAnalyser: AnalyserNode | null = null;
  public outputAnalyser: AnalyserNode | null = null;
  private outputGainNode: GainNode | null = null;
  
  // Buffering / Playback details
  private nextStartTime = 0;
  private activeSources: AudioBufferSourceNode[] = [];
  
  // State Callbacks
  private onStateChange: (state: LiveState) => void;
  private onTranscription: (role: "user" | "model", text: string) => void;
  private onUserLiveText?: (text: string, isFinal: boolean) => void;
  private onFallbackTurn?: (text: string) => Promise<{ reply: string; lang?: string } | null>;
  private onToolCall: (name: string, args: any, callback: (result: any) => void) => void;
  private onError: (error: string) => void;
  private onMemorySync?: (memories: any[]) => void;
  private onEvent?: (data: any) => void;
  public query = "";
  
  private currentState: LiveState = "disconnected";
  private isActivated = false;
  private lastSpeechAt = 0;

  // Browser Web Speech API for instantaneous word-by-word live typing while speaking
  private recognition: any = null;
  private recognitionLang = "en-IN";
  private autoLang = true;
  private speechResultStart = 0;
  private speechResultCount = 0;
  private speechRestartTimer: any = null;

  // Serverless / non-WS voice fallback (e.g. Vercel deployment)
  private wsConnectedOnce = false;
  private fallbackMode = false;
  private fallbackPendingText = "";
  private fallbackSubmitTimer: any = null;
  private fallbackBusy = false;
  private fallbackQueue: string[] = [];
  private fallbackSpeakTimer: any = null;

  constructor(handlers: {
    onStateChange: (state: LiveState) => void;
    onTranscription: (role: "user" | "model", text: string) => void;
    onUserLiveText?: (text: string, isFinal: boolean) => void;
    onFallbackTurn?: (text: string) => Promise<{ reply: string; lang?: string } | null>;
    onToolCall: (name: string, args: any, callback: (result: any) => void) => void;
    onError: (error: string) => void;
    onMemorySync?: (memories: any[]) => void;
    onEvent?: (data: any) => void;
  }) {
    this.onEvent = handlers.onEvent;
    this.onStateChange = handlers.onStateChange;
    this.onTranscription = handlers.onTranscription;
    this.onUserLiveText = handlers.onUserLiveText;
    this.onFallbackTurn = handlers.onFallbackTurn;
    this.onToolCall = handlers.onToolCall;
    this.onError = handlers.onError;
    this.onMemorySync = handlers.onMemorySync;
  }

  private setState(state: LiveState) {
    this.currentState = state;
    this.onStateChange(state);
  }

  public getState(): LiveState {
    return this.currentState;
  }

  /**
   * Pushes a compressed JPEG base64 screenshot frame directly to the live WebSocket server.
   */
  public sendVideoFrame(base64Data: string) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN && this.currentState !== "disconnected") {
      this.ws.send(JSON.stringify({ type: "video", video: base64Data }));
    }
  }

  /** Sends a typed message into the live conversation (fallback when mic is noisy). */
  public sendText(text: string) {
    if (this.fallbackMode) {
      void this.runFallbackTurn(text);
      return;
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify({ type: "text", text }));
  }

  /** Sends an arbitrary JSON control frame (e.g. pitch-mode slide changes). */
  public sendJson(obj: any) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(obj));
  }

  /** Sets active speech recognition and Myraa reply language ("Auto" when langName is empty). */
  public setLanguage(bcp47: string, langName = "") {
    this.autoLang = !langName;
    const nextCode = bcp47 || "en-IN";
    const changedCode = this.recognitionLang !== nextCode;
    this.recognitionLang = nextCode;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: "set_language", lang: langName }));
    }
    if (changedCode && this.recognition) {
      try { this.recognition.abort(); } catch {}
    }
  }

  /** Advance past results from the previous turn so the next spoken turn starts fresh. */
  public resetSpeechTurn() {
    this.speechResultStart = this.speechResultCount;
  }

  private startSpeechRecognition() {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR || !this.isActivated || this.recognition) return;
    try {
      const rec = new SR();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = this.recognitionLang;
      this.speechResultStart = 0;
      this.speechResultCount = 0;

      rec.onresult = (event: any) => {
        this.speechResultCount = event.results.length;
        if (this.currentState === "speaking") {
          this.speechResultStart = event.results.length;
          return;
        }
        let finalStr = "";
        let interimStr = "";
        for (let i = this.speechResultStart; i < event.results.length; i++) {
          const res = event.results[i];
          const txt = res[0]?.transcript || "";
          if (res.isFinal) finalStr += txt + " ";
          else interimStr += txt;
        }
        const combined = (finalStr + interimStr).trim();
        if (!combined) return;
        const isFinal = !interimStr.trim() && !!finalStr.trim();
        this.onUserLiveText?.(combined, isFinal);
        if (this.fallbackMode) {
          this.fallbackPendingText = combined;
          clearTimeout(this.fallbackSubmitTimer);
          this.fallbackSubmitTimer = setTimeout(() => {
            const pending = this.fallbackPendingText.trim();
            if (pending) {
              this.fallbackPendingText = "";
              this.resetSpeechTurn();
              void this.runFallbackTurn(pending);
            }
          }, isFinal ? 550 : 1250);
          return;
        }
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(JSON.stringify({ type: "user_speech", text: combined, isFinal }));
        }
      };

      rec.onerror = (ev: any) => {
        if (ev?.error === "not-allowed" || ev?.error === "service-not-allowed") {
          this.recognition = null;
        }
      };

      rec.onend = () => {
        this.recognition = null;
        if (this.isActivated && this.currentState !== "disconnected") {
          clearTimeout(this.speechRestartTimer);
          this.speechRestartTimer = setTimeout(() => {
            if (this.isActivated && this.currentState !== "disconnected") this.startSpeechRecognition();
          }, 150);
        }
      };

      rec.start();
      this.recognition = rec;
    } catch {
      this.recognition = null;
    }
  }

  private stopSpeechRecognition() {
    clearTimeout(this.speechRestartTimer);
    if (this.recognition) {
      const r = this.recognition;
      this.recognition = null;
      try { r.onend = null; r.abort(); } catch {}
    }
  }

  /** Call synchronously inside a click handler before any async work so AudioContexts unlock cleanly. */
  public primeAudio() {
    const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioContextClass) return;
    if (!this.inputAudioCtx || this.inputAudioCtx.state === "closed") {
      try { this.inputAudioCtx = new AudioContextClass({ sampleRate: 16000 }); }
      catch { this.inputAudioCtx = new AudioContextClass(); }
    }
    if (!this.outputAudioCtx || this.outputAudioCtx.state === "closed") {
      try { this.outputAudioCtx = new AudioContextClass({ sampleRate: 24000 }); }
      catch { this.outputAudioCtx = new AudioContextClass(); }
    }
    if (this.inputAudioCtx.state === "suspended") void this.inputAudioCtx.resume().catch(() => {});
    if (this.outputAudioCtx.state === "suspended") void this.outputAudioCtx.resume().catch(() => {});
  }

  private async activateRestVoiceFallback() {
    if (this.fallbackMode || !this.isActivated || !this.onFallbackTurn) return;
    this.fallbackMode = true;
    try { this.ws?.close(); } catch {}
    this.ws = null;
    try {
      this.primeAudio();
      if (!this.micStream && navigator.mediaDevices?.getUserMedia) {
        this.micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        if (this.inputAudioCtx && !this.inputAnalyser) {
          this.inputAnalyser = this.inputAudioCtx.createAnalyser();
          this.inputAnalyser.fftSize = 256;
          this.micSourceNode = this.inputAudioCtx.createMediaStreamSource(this.micStream);
          this.micSourceNode.connect(this.inputAnalyser);
        }
      }
      this.setState("listening");
      this.startSpeechRecognition();
    } catch (e: any) {
      this.onError(e?.message || "Microphone access needed for voice.");
      this.disconnect();
    }
  }

  private async playTtsAudio(base64Audio: string, mimeType: string): Promise<boolean> {
    try {
      this.primeAudio();
      if (!this.outputAudioCtx) return false;
      if (this.outputAudioCtx.state === "suspended") await this.outputAudioCtx.resume().catch(() => {});
      if (!this.outputGainNode) {
        this.outputGainNode = this.outputAudioCtx.createGain();
        this.outputAnalyser = this.outputAudioCtx.createAnalyser();
        this.outputAnalyser.fftSize = 256;
        this.outputAnalyser.smoothingTimeConstant = 0.8;
        this.outputGainNode.connect(this.outputAnalyser);
        this.outputAnalyser.connect(this.outputAudioCtx.destination);
      }
      if (/wav|mp3|mpeg|ogg/i.test(mimeType)) {
        const bytes = base64ToUint8Array(base64Audio);
        const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
        const decoded = await this.outputAudioCtx.decodeAudioData(ab);
        const src = this.outputAudioCtx.createBufferSource();
        src.buffer = decoded;
        src.connect(this.outputGainNode);
        this.setState("speaking");
        await new Promise<void>((resolve) => {
          src.onended = () => {
            const idx = this.activeSources.indexOf(src);
            if (idx > -1) this.activeSources.splice(idx, 1);
            resolve();
          };
          this.activeSources.push(src);
          src.start();
        });
        if (this.isActivated) {
          this.setState("listening");
          this.onEvent?.({ type: "turnComplete" });
        }
        return true;
      }
      // Raw 24kHz Int16 PCM (audio/L16)
      this.playAudioPCMChunk(base64Audio);
      const byteLen = base64ToUint8Array(base64Audio).byteLength;
      const ms = Math.max(800, Math.round((byteLen / (24000 * 2)) * 1000) + 150);
      clearTimeout(this.fallbackSpeakTimer);
      this.fallbackSpeakTimer = setTimeout(() => {
        if (this.isActivated && this.activeSources.length === 0) {
          this.setState("listening");
          this.onEvent?.({ type: "turnComplete" });
        }
      }, ms);
      return true;
    } catch {
      return false;
    }
  }

  private async runFallbackTurn(userText: string) {
    const clean = userText.trim();
    if (!this.onFallbackTurn || !clean) return;
    if (this.fallbackBusy) {
      this.fallbackQueue.push(clean);
      return;
    }
    this.fallbackBusy = true;
    try {
      const out = await this.onFallbackTurn(clean);
      if (!this.isActivated || !out?.reply) return;
      this.onTranscription("model", out.reply);
      // Prefer Gemini Aoede neural voice over /api/tts; fall back to browser speechSynthesis only if unavailable
      let playedNeural = false;
      try {
        const ttsRes = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: out.reply }),
        });
        if (ttsRes.ok) {
          const data = await ttsRes.json();
          if (data?.audio) playedNeural = await this.playTtsAudio(data.audio, data.mimeType || "audio/L16");
        }
      } catch {}
      if (!playedNeural && typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
          const u = new SpeechSynthesisUtterance(out.reply);
          u.lang = this.recognitionLang || (/[\u0900-\u097F]/.test(out.reply) ? "hi-IN" : /[\u0A80-\u0AFF]/.test(out.reply) ? "gu-IN" : "en-IN");
          const finish = () => {
            clearTimeout(this.fallbackSpeakTimer);
            if (this.isActivated) {
              this.setState("listening");
              this.onEvent?.({ type: "turnComplete" });
            }
          };
          u.onstart = () => { if (this.isActivated) this.setState("speaking"); };
          u.onend = finish;
          u.onerror = finish;
          this.setState("speaking");
          window.speechSynthesis.speak(u);
          try { window.speechSynthesis.resume(); } catch {}
          clearTimeout(this.fallbackSpeakTimer);
          this.fallbackSpeakTimer = setTimeout(finish, Math.max(4000, out.reply.length * 85));
        } catch {
          this.setState("listening");
        }
      }
    } finally {
      this.fallbackBusy = false;
      const next = this.fallbackQueue.shift();
      if (next && this.isActivated) void this.runFallbackTurn(next);
    }
  }

  // Requests microphone and creates connections
  public async connect() {
    if (this.isActivated) return;
    this.isActivated = true;
    this.wsConnectedOnce = false;
    this.fallbackMode = false;
    this.setState("connecting");
    this.primeAudio();

    try {
      // 1. Establish custom WebSocket server bridge (use VITE_WS_URL when split from Vercel frontend)
      const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
      const wsBase = ((import.meta as any).env?.VITE_WS_URL || `${protocol}//${window.location.host}`).replace(/\/$/, "");
      this.ws = new WebSocket(`${wsBase}/live${this.query}`);
      this.ws.binaryType = "blob";

      this.ws.onopen = async () => {
        this.wsConnectedOnce = true;
        console.log("[Myraa] Connected to server side WS bridge");
        try {
          // Guard against early user disconnect during connection setup
          if (!this.isActivated) return;

          // Safe, cross-browser AudioContext initialization
          const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
          if (!AudioContextClass) {
            throw new Error("Holographic audio link unsupported: Web Audio API missing in browser.");
          }

          this.primeAudio();
          if (!this.inputAudioCtx || !this.outputAudioCtx) {
            throw new Error("AudioContext could not be initialized.");
          }

          // Ensure Audio Contexts are active and resumed to bypass browser security blocks
          if (this.inputAudioCtx.state === "suspended") {
            await this.inputAudioCtx.resume().catch(() => {});
          }
          if (this.outputAudioCtx.state === "suspended") {
            await this.outputAudioCtx.resume().catch(() => {});
          }
          
          // Setup custom output Analyser & Volume Gains
          this.outputGainNode = this.outputAudioCtx.createGain();
          this.outputAnalyser = this.outputAudioCtx.createAnalyser();
          this.outputAnalyser.fftSize = 256;
          this.outputAnalyser.smoothingTimeConstant = 0.8;
          
          this.outputGainNode.connect(this.outputAnalyser);
          this.outputAnalyser.connect(this.outputAudioCtx.destination);
          
          // Obtain User Microphone layout
          const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            }
          });

          // Safeguard: Check if we disconnected while waiting for user to grant mic permissions
          if (!this.isActivated || !this.inputAudioCtx || !this.outputAudioCtx) {
            stream.getTracks().forEach((track) => {
              try {
                track.stop();
              } catch (e) {}
            });
            return;
          }

          this.micStream = stream;
          const audioTrack = stream.getAudioTracks()[0];
          if (audioTrack) {
            audioTrack.onended = () => {
              if (this.isActivated) this.onError("Microphone disconnected. Please check your mic and reconnect.");
            };
          }

          // Setup custom input Analyser
          this.inputAnalyser = this.inputAudioCtx.createAnalyser();
          this.inputAnalyser.fftSize = 256;
          
          this.micSourceNode = this.inputAudioCtx.createMediaStreamSource(this.micStream);
          this.micSourceNode.connect(this.inputAnalyser);

          // Stream input PCM 16-bit @ 16kHz to WS (silent sink prevents speaker bleed / AEC interference)
          const silentSink = this.inputAudioCtx.createGain();
          silentSink.gain.value = 0;
          this.micProcessorNode = this.inputAudioCtx.createScriptProcessor(2048, 1, 1);
          this.micSourceNode.connect(this.micProcessorNode);
          this.micProcessorNode.connect(silentSink);
          silentSink.connect(this.inputAudioCtx.destination);

          this.micProcessorNode.onaudioprocess = (e) => {
            if (this.currentState === "disconnected" || this.currentState === "connecting") return;
            if (this.inputAudioCtx?.state === "suspended") void this.inputAudioCtx.resume().catch(() => {});
            
            const raw = e.inputBuffer.getChannelData(0);
            const channelData = downsampleTo16k(raw, this.inputAudioCtx?.sampleRate || 16000);

            // Noise gate with 550ms hangover: send clean digital silence during room hum so Gemini ASR doesn't hallucinate stray words
            let sumSq = 0;
            for (let i = 0; i < channelData.length; i++) sumSq += channelData[i] * channelData[i];
            const rms = Math.sqrt(sumSq / Math.max(1, channelData.length));
            const now = Date.now();
            if (rms > 0.0035) this.lastSpeechAt = now;
            if (now - this.lastSpeechAt > 550) channelData.fill(0);
            
            // Convert to base64 Int16 Little Endian PCM
            const pcmBuffer = floatTo16BitPCM(channelData);
            const base64 = base64ArrayBuffer(pcmBuffer);
            
            if (this.ws && this.ws.readyState === WebSocket.OPEN) {
              this.ws.send(JSON.stringify({ audio: base64 }));
            }
          };

          // Sound setups are fully functional
          this.setState("listening");
          this.startSpeechRecognition();

        } catch (audioError: any) {
          console.error("Audio Context or Microphone Initialization Failed:", audioError);
          this.onError(`Permission error: ${audioError.message || "Microphone required for holographic Live link."}`);
          this.disconnect();
        }
      };

      this.ws.onmessage = async (event) => {
        try {
          const data = JSON.parse(event.data);
          
          // Root Error Handler message
          if (data.type === "error") {
            this.onError(data.error);
            this.disconnect();
            return;
          }

          if (["session", "action", "thinking", "portal", "human_joined", "agent_message", "conv_sync", "transcription_replace", "slide", "demo"].includes(data.type)) {
            this.onEvent?.(data);
            return;
          }

          if (data.type === "lang_detected") {
            if (this.autoLang && data.bcp47 && data.bcp47 !== this.recognitionLang) {
              this.recognitionLang = data.bcp47;
              if (this.recognition) { try { this.recognition.abort(); } catch {} }
            }
            this.onEvent?.(data);
            return;
          }

          // Handle server-side states
          if (data.type === "status") {
            console.log("[Myraa WS Status]:", data.status);
            if (data.status === "connecting_gemini") {
              // Wait for Gemini Live connection
            } else if (data.status === "connected") {
              this.setState("listening");
            } else if (data.status === "session_closed") {
              if (this.isActivated) this.onError("Voice session closed. Tap the mic to reconnect.");
              this.disconnect();
            }
            return;
          }

          // Handle audio payload (24kHzPCM model response)
          if (data.type === "audio" && data.audio) {
            this.playAudioPCMChunk(data.audio);
          }

          // Handle interruption signal (e.g. user talked over Myraa)
          if (data.type === "interrupted") {
            this.handleInterruption();
            this.onEvent?.({ type: "interrupted" });
          }

          // Turn complete
          if (data.type === "turnComplete") {
            this.onEvent?.({ type: "turnComplete" });
            // Once Myraa completes speaking, change visual state back to listening
            setTimeout(() => {
              if (this.activeSources.length === 0 && this.currentState === "speaking") {
                this.setState("listening");
              }
            }, 100);
          }

          // Handle live captions transcription
          if (data.type === "transcription") {
            this.onTranscription(data.role, data.text);
          }

          // Handle memory synchronization
          if (data.type === "memory_sync" && data.memories) {
            if (this.onMemorySync) {
              this.onMemorySync(data.memories);
            }
          }

          // Handle Tool Calling
          if (data.type === "toolCall") {
            const { callId, name, args } = data;
            this.onToolCall(name, args, (result) => {
              // Send back execution result to server bridge
              if (this.ws && this.ws.readyState === WebSocket.OPEN) {
                this.ws.send(JSON.stringify({
                  type: "toolResponse",
                  id: callId,
                  name: name,
                  output: result
                }));
              }
            });
          }

        } catch (parseError) {
          console.error("Error reading server packet:", parseError);
        }
      };

      this.ws.onerror = (wsError) => {
        console.error("WebSocket transport error:", wsError);
        if (!this.wsConnectedOnce && this.onFallbackTurn) {
          void this.activateRestVoiceFallback();
          return;
        }
        this.onError("Holographic network link lost. Please check connection.");
        this.disconnect();
      };

      this.ws.onclose = () => {
        console.log("WebSocket connection closed");
        if (this.fallbackMode) return;
        if (!this.wsConnectedOnce && this.onFallbackTurn && this.isActivated) {
          void this.activateRestVoiceFallback();
          return;
        }
        this.disconnect();
      };

    } catch (e: any) {
      console.error("Connection establish sequence failed:", e);
      this.onError(e.message || "Failed to initialize active channel.");
      this.disconnect();
    }
  }

  // Interruption triggers: fades out and stops all active audio players smoothly
  private handleInterruption() {
    console.log("[Audio] Interruption signal received; smoothly fading out play logs.");
    
    if (this.outputAudioCtx && this.outputGainNode) {
      const now = this.outputAudioCtx.currentTime;
      // Smoothly fade out over 0.2 seconds
      this.outputGainNode.gain.setValueAtTime(this.outputGainNode.gain.value, now);
      this.outputGainNode.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      
      setTimeout(() => {
        // Stop all playing nodes after fade out
        this.activeSources.forEach((source) => {
          try {
            source.stop();
          } catch (err) {}
        });
        this.activeSources = [];
        this.nextStartTime = 0;
        
        // Reset gain back to normal for next speech
        if (this.outputGainNode) {
          this.outputGainNode.gain.setValueAtTime(1.0, this.outputAudioCtx.currentTime);
        }
        
        // Set state back to user listening
        this.setState("listening");
      }, 250);
    } else {
      // Fallback if context is missing
      this.activeSources.forEach((source) => {
        try { source.stop(); } catch (err) {}
      });
      this.activeSources = [];
      this.nextStartTime = 0;
      this.setState("listening");
    }
  }

  // Direct raw PCM chunk scheduled playback at 24kHz
  private playAudioPCMChunk(base64Audio: string) {
    if (!this.outputAudioCtx || !this.outputGainNode) return;

    try {
      this.setState("speaking");
      const uint8Array = base64ToUint8Array(base64Audio);
      const floats = pcm16ToFloats(uint8Array);

      // Create AudioBuffer of 24000Hz (the exact playback sample rate of Gemini outputs)
      const buffer = this.outputAudioCtx.createBuffer(1, floats.length, 24000);
      buffer.getChannelData(0).set(floats);

      // Create Buffer source
      const source = this.outputAudioCtx.createBufferSource();
      source.buffer = buffer;

      // Connect source to gain which is routed to analyser & speakers
      source.connect(this.outputGainNode);

      const currentTime = this.outputAudioCtx.currentTime;
      
      // Gapless scheduler sync
      if (this.nextStartTime < currentTime) {
        // Start fresh: 30ms ahead to bridge schedule timing
        this.nextStartTime = currentTime + 0.03;
      }

      source.start(this.nextStartTime);
      this.nextStartTime += buffer.duration;

      // Keep reference to handle real-time interruptions
      source.onended = () => {
        const index = this.activeSources.indexOf(source);
        if (index > -1) {
          this.activeSources.splice(index, 1);
        }
        
        // If there are no more active play nodes, revert state back to listening
        if (this.activeSources.length === 0 && this.currentState === "speaking") {
          this.setState("listening");
        }
      };

      this.activeSources.push(source);

    } catch (playbackError) {
      console.error("PCM Chunk buffering/playback failed:", playbackError);
    }
  }

  // Fully cleanup and release microphones & connection sockets
  public disconnect() {
    this.isActivated = false;
    this.fallbackMode = false;
    clearTimeout(this.fallbackSubmitTimer);
    clearTimeout(this.fallbackSpeakTimer);
    this.fallbackQueue = [];
    try { if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel(); } catch {}
    this.stopSpeechRecognition();
    this.setState("disconnected");

    // Close WS socket
    if (this.ws) {
      try {
        this.ws.close();
      } catch (e) {}
      this.ws = null;
    }

    // Stop and release user microphone streams
    if (this.micStream) {
      this.micStream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch (e) {}
      });
      this.micStream = null;
    }

    // Disconnect routing nodes
    if (this.micProcessorNode) {
      try {
        this.micProcessorNode.disconnect();
      } catch (e) {}
      this.micProcessorNode = null;
    }

    if (this.micSourceNode) {
      try {
        this.micSourceNode.disconnect();
      } catch (e) {}
      this.micSourceNode = null;
    }

    // Close Audio contexts
    if (this.inputAudioCtx) {
      try {
        this.inputAudioCtx.close();
      } catch (e) {}
      this.inputAudioCtx = null;
    }

    if (this.outputAudioCtx) {
      try {
        this.outputAudioCtx.close();
      } catch (e) {}
      this.outputAudioCtx = null;
    }

    this.activeSources = [];
    this.nextStartTime = 0;
    this.inputAnalyser = null;
    this.outputAnalyser = null;
    this.outputGainNode = null;
  }
}
