import { parse_lyrics, type LyricLine } from "@core/lyrics_parser"
import { clamp_pitch_shift_semitones, MAX_PITCH_SHIFT_SEMITONES, MIN_PITCH_SHIFT_SEMITONES } from "@core/pitch_shifter"
import { generate_demo_song, DEMO_SONGS, type DemoSongInfo } from "../demo_song"
import pitch_shifter_worklet_url from "../pitch_shifter.worklet?worker&url"
import { pitch_controller } from "./pitch.controller"

export type { LyricLine, DemoSongInfo }
export { DEMO_SONGS, MAX_PITCH_SHIFT_SEMITONES, MIN_PITCH_SHIFT_SEMITONES }

export type TrackMode = "instrumental" | "both" | "vocals"

const SYNC_DRIFT_THRESHOLD_SECONDS = 0.08
const PITCH_SHIFTER_WORKLET_NAME = "resona-pitch-shifter"

export interface SongMetadata {
    video_id: string
    title: string
    artist: string
    duration: number
    has_lyrics: boolean
}

export interface KaraokeSnapshot {
    video_id: string | null
    status: "idle" | "loading" | "ready" | "error"
    error: string | null
    meta: SongMetadata | null
    lyrics: LyricLine[]
    current_time: number
    duration: number
    is_playing: boolean
    track_mode: TrackMode
    has_vocals: boolean
    pitch_shift_semitones: number
}

export interface LoadLocalSongOptions {
    instrumental: File | Blob | string
    vocals?: File | Blob | string | null
    lyrics?: string | File | LyricLine[] | null
    meta?: Partial<SongMetadata>
}

export class KaraokeController extends EventTarget {
    private video_id: string | null = null
    private status: KaraokeSnapshot["status"] = "idle"
    private error: string | null = null
    private meta: SongMetadata | null = null
    private lyrics: LyricLine[] = []
    private current_time = 0
    private duration = 0
    private is_playing = false
    private track_mode: TrackMode = "instrumental"
    private has_vocals = false
    private pitch_shift_semitones = 0

    private instrumental_url: string | null = null
    private vocals_url: string | null = null
    private active_object_urls: string[] = []

    private instrumental_audio: HTMLAudioElement | null = null
    private vocals_audio: HTMLAudioElement | null = null

    // Web Audio mixing & tempo-preserving pitch shift graph
    private audio_context: AudioContext | null = null
    private graph_init_promise: Promise<void> | null = null
    private mix_bus: GainNode | null = null
    private bypass_gain: GainNode | null = null
    private wet_gain: GainNode | null = null
    private pitch_shifter_node: AudioWorkletNode | null = null
    private instrumental_source: MediaElementAudioSourceNode | null = null
    private instrumental_gain: GainNode | null = null
    private vocals_source: MediaElementAudioSourceNode | null = null
    private vocals_gain: GainNode | null = null

    private cached_snapshot: KaraokeSnapshot | null = null

    public get_snapshot = (): KaraokeSnapshot => {
        if (!this.cached_snapshot) {
            this.cached_snapshot = {
                video_id: this.video_id,
                status: this.status,
                error: this.error,
                meta: this.meta,
                lyrics: this.lyrics,
                current_time: this.current_time,
                duration: this.duration,
                is_playing: this.is_playing,
                track_mode: this.track_mode,
                has_vocals: this.has_vocals,
                pitch_shift_semitones: this.pitch_shift_semitones
            }
        }
        return this.cached_snapshot
    }

    public subscribe = (listener: () => void): (() => void) => {
        this.addEventListener("change", listener)
        return () => this.removeEventListener("change", listener)
    }

    private notify_change(): void {
        this.cached_snapshot = null
        this.dispatchEvent(new Event("change"))
    }

    private ensure_audio_graph = async (): Promise<void> => {
        if (typeof window === "undefined") return

        if (!this.audio_context) {
            const audio_ctx_class =
                window.AudioContext ||
                (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
            if (!audio_ctx_class) return

            const ctx = new audio_ctx_class()
            const mix_bus = ctx.createGain()
            const bypass_gain = ctx.createGain()
            const wet_gain = ctx.createGain()

            bypass_gain.gain.value = 1
            wet_gain.gain.value = 0

            mix_bus.connect(bypass_gain)
            bypass_gain.connect(ctx.destination)

            this.audio_context = ctx
            this.mix_bus = mix_bus
            this.bypass_gain = bypass_gain
            this.wet_gain = wet_gain

            this.graph_init_promise = (async () => {
                if (!ctx.audioWorklet) return
                try {
                    await ctx.audioWorklet.addModule(pitch_shifter_worklet_url)
                    if (this.audio_context !== ctx || !this.mix_bus || !this.wet_gain) return

                    const shifter = new AudioWorkletNode(ctx, PITCH_SHIFTER_WORKLET_NAME, {
                        numberOfInputs: 1,
                        numberOfOutputs: 1,
                        outputChannelCount: [2]
                    })
                    this.mix_bus.connect(shifter)
                    shifter.connect(this.wet_gain)
                    this.wet_gain.connect(ctx.destination)
                    this.pitch_shifter_node = shifter
                    this.apply_pitch_shift(true)
                } catch (err) {
                    console.warn("[KaraokeController] Pitch shifter worklet unavailable:", err)
                }
            })()
        }

        if (this.graph_init_promise) {
            await this.graph_init_promise
        }

        if (this.audio_context && this.audio_context.state === "suspended") {
            await this.audio_context.resume()
        }

        this.attach_media_sources()
        this.apply_track_gains(true)
        this.apply_pitch_shift(true)
    }

    private attach_media_sources(): void {
        const ctx = this.audio_context
        const mix_bus = this.mix_bus
        if (!ctx || !mix_bus) return

        if (this.instrumental_audio && !this.instrumental_source) {
            this.instrumental_audio.muted = false
            const source = ctx.createMediaElementSource(this.instrumental_audio)
            const gain = ctx.createGain()
            source.connect(gain)
            gain.connect(mix_bus)
            this.instrumental_source = source
            this.instrumental_gain = gain
        }

        if (this.vocals_audio && !this.vocals_source) {
            this.vocals_audio.muted = false
            const source = ctx.createMediaElementSource(this.vocals_audio)
            const gain = ctx.createGain()
            source.connect(gain)
            gain.connect(mix_bus)
            this.vocals_source = source
            this.vocals_gain = gain
        }
    }

    private detach_media_sources(): void {
        if (this.instrumental_source) {
            this.instrumental_source.disconnect()
            this.instrumental_source = null
        }
        if (this.instrumental_gain) {
            this.instrumental_gain.disconnect()
            this.instrumental_gain = null
        }
        if (this.vocals_source) {
            this.vocals_source.disconnect()
            this.vocals_source = null
        }
        if (this.vocals_gain) {
            this.vocals_gain.disconnect()
            this.vocals_gain = null
        }
    }

    private apply_track_gains(immediate = false): void {
        const inst_level = this.track_mode === "vocals" ? 0 : 1
        const vocal_level = this.track_mode === "instrumental" ? 0 : 1

        if (this.audio_context && this.instrumental_gain) {
            const now = this.audio_context.currentTime
            if (immediate) {
                this.instrumental_gain.gain.setValueAtTime(inst_level, now)
            } else {
                this.instrumental_gain.gain.setTargetAtTime(inst_level, now, 0.015)
            }
            if (this.vocals_gain) {
                if (immediate) {
                    this.vocals_gain.gain.setValueAtTime(vocal_level, now)
                } else {
                    this.vocals_gain.gain.setTargetAtTime(vocal_level, now, 0.015)
                }
            }
            return
        }

        if (this.instrumental_audio) {
            this.instrumental_audio.muted = inst_level === 0
        }
        if (this.vocals_audio) {
            this.vocals_audio.muted = vocal_level === 0
        }
    }

    private apply_pitch_shift(immediate = false): void {
        const ctx = this.audio_context
        if (!ctx || !this.bypass_gain || !this.wet_gain) return

        const now = ctx.currentTime
        const is_shifted = this.pitch_shift_semitones !== 0 && this.pitch_shifter_node !== null

        if (this.pitch_shifter_node) {
            const semitones_param = this.pitch_shifter_node.parameters.get("semitones")
            semitones_param?.setValueAtTime(this.pitch_shift_semitones, now)
        }

        const dry_target = is_shifted ? 0 : 1
        const wet_target = is_shifted ? 1 : 0

        if (immediate) {
            this.bypass_gain.gain.setValueAtTime(dry_target, now)
            this.wet_gain.gain.setValueAtTime(wet_target, now)
        } else {
            this.bypass_gain.gain.setTargetAtTime(dry_target, now, 0.02)
            this.wet_gain.gain.setTargetAtTime(wet_target, now, 0.02)
        }
    }

    private reset_pitch_shifter_buffer(): void {
        this.pitch_shifter_node?.port.postMessage({ type: "reset" })
    }

    private dispose_audio_element(audio: HTMLAudioElement | null): void {
        if (!audio) return
        audio.pause()
        audio.removeAttribute("src")
        audio.load()
    }

    private cleanup_audio(): void {
        this.detach_media_sources()
        this.dispose_audio_element(this.instrumental_audio)
        this.dispose_audio_element(this.vocals_audio)
        this.instrumental_audio = null
        this.vocals_audio = null
        this.reset_pitch_shifter_buffer()

        for (const url of this.active_object_urls) {
            URL.revokeObjectURL(url)
        }
        this.active_object_urls = []
        this.instrumental_url = null
        this.vocals_url = null
    }

    public load_local_data = async (options: LoadLocalSongOptions): Promise<void> => {
        this.pause()
        this.cleanup_audio()

        this.status = "loading"
        this.error = null
        this.notify_change()

        try {
            // Instrumental URL
            if (typeof options.instrumental === "string") {
                this.instrumental_url = options.instrumental
            } else {
                const url = URL.createObjectURL(options.instrumental)
                this.active_object_urls.push(url)
                this.instrumental_url = url
            }

            // Vocals URL (optional)
            if (options.vocals) {
                if (typeof options.vocals === "string") {
                    this.vocals_url = options.vocals
                } else {
                    const url = URL.createObjectURL(options.vocals)
                    this.active_object_urls.push(url)
                    this.vocals_url = url
                }
                this.has_vocals = true
            } else {
                this.vocals_url = null
                this.has_vocals = false
            }

            // Parse Lyrics
            if (options.lyrics) {
                if (typeof options.lyrics === "string") {
                    this.lyrics = parse_lyrics(options.lyrics)
                } else if (options.lyrics instanceof File) {
                    const text = await options.lyrics.text()
                    this.lyrics = parse_lyrics(text)
                } else if (Array.isArray(options.lyrics)) {
                    this.lyrics = options.lyrics
                } else {
                    this.lyrics = []
                }
            } else {
                this.lyrics = []
            }

            // Metadata
            const title =
                options.meta?.title ||
                (options.instrumental instanceof File
                    ? options.instrumental.name.replace(/\.[^/.]+$/, "")
                    : "Custom Track")
            const artist = options.meta?.artist || "Local Audio"
            const video_id = options.meta?.video_id || `local-${Date.now()}`

            this.video_id = video_id
            this.meta = {
                video_id,
                title,
                artist,
                duration: 0,
                has_lyrics: this.lyrics.length > 0
            }

            this.track_mode = "instrumental"
            this.pitch_shift_semitones = 0
            this.current_time = 0
            this.duration = 0

            // Initialize master instrumental track
            const instrumental = new Audio(this.instrumental_url)
            instrumental.preload = "auto"

            // Initialize synchronized optional vocals track
            let vocals: HTMLAudioElement | null = null
            if (this.vocals_url) {
                vocals = new Audio(this.vocals_url)
                vocals.preload = "auto"
                vocals.addEventListener("error", () => {
                    if (this.vocals_audio !== vocals) return
                    console.warn("[KaraokeController] Failed to load vocal track; falling back to instrumental only.")
                    if (this.vocals_source) {
                        this.vocals_source.disconnect()
                        this.vocals_source = null
                    }
                    if (this.vocals_gain) {
                        this.vocals_gain.disconnect()
                        this.vocals_gain = null
                    }
                    this.dispose_audio_element(vocals)
                    this.vocals_audio = null
                    this.has_vocals = false
                    if (this.track_mode !== "instrumental") {
                        this.track_mode = "instrumental"
                        this.apply_track_gains()
                    }
                    this.notify_change()
                })
            }

            instrumental.addEventListener("loadedmetadata", () => {
                if (this.instrumental_audio !== instrumental) return
                this.duration = instrumental.duration
                if (this.meta) {
                    this.meta.duration = instrumental.duration
                }
                this.notify_change()
            })

            instrumental.addEventListener("ended", () => {
                if (this.instrumental_audio !== instrumental) return
                if (this.vocals_audio) {
                    this.vocals_audio.pause()
                }
                this.is_playing = false
                this.notify_change()
            })

            instrumental.addEventListener("waiting", () => {
                if (this.instrumental_audio !== instrumental) return
                if (this.vocals_audio && !this.vocals_audio.paused) {
                    this.vocals_audio.pause()
                }
            })

            instrumental.addEventListener("playing", () => {
                if (this.instrumental_audio !== instrumental) return
                if (this.vocals_audio && this.is_playing) {
                    if (
                        Math.abs(this.vocals_audio.currentTime - instrumental.currentTime) >
                        SYNC_DRIFT_THRESHOLD_SECONDS
                    ) {
                        this.vocals_audio.currentTime = instrumental.currentTime
                    }
                    if (this.vocals_audio.paused) {
                        void this.vocals_audio.play().catch((err) => {
                            console.warn("[KaraokeController] Vocal track resume failed:", err)
                        })
                    }
                }
            })

            instrumental.addEventListener("timeupdate", () => {
                if (this.instrumental_audio !== instrumental) return
                this.current_time = instrumental.currentTime
                if (
                    this.vocals_audio &&
                    this.is_playing &&
                    !this.vocals_audio.paused &&
                    Math.abs(this.vocals_audio.currentTime - instrumental.currentTime) > SYNC_DRIFT_THRESHOLD_SECONDS
                ) {
                    this.vocals_audio.currentTime = instrumental.currentTime
                }
                this.notify_change()
            })

            instrumental.addEventListener("error", () => {
                if (this.instrumental_audio !== instrumental) return
                this.status = "error"
                this.error = "Failed to load audio format. Please check file format."
                this.notify_change()
            })

            this.instrumental_audio = instrumental
            this.vocals_audio = vocals
            this.attach_media_sources()
            this.apply_track_gains(true)
            this.apply_pitch_shift(true)

            this.status = "ready"
            this.notify_change()
        } catch (err) {
            this.status = "error"
            this.error = err instanceof Error ? err.message : "Failed to load local track"
            this.notify_change()
        }
    }

    public load_demo_song = async (video_id?: string): Promise<void> => {
        this.status = "loading"
        this.error = null
        this.notify_change()

        try {
            const demo = await generate_demo_song(video_id)
            await this.load_local_data({
                instrumental: demo.instrumental,
                vocals: demo.vocals,
                lyrics: demo.lyrics,
                meta: demo.meta
            })
        } catch (err) {
            this.status = "error"
            this.error = err instanceof Error ? err.message : "Failed to load demo track"
            this.notify_change()
        }
    }

    public unload_song = (): void => {
        this.pause()
        this.cleanup_audio()
        this.status = "idle"
        this.video_id = null
        this.error = null
        this.meta = null
        this.lyrics = []
        this.current_time = 0
        this.duration = 0
        this.track_mode = "instrumental"
        this.has_vocals = false
        this.pitch_shift_semitones = 0
        this.apply_pitch_shift(true)
        this.notify_change()
    }

    public set_track_mode = (mode: TrackMode): void => {
        if (this.status !== "ready" || !this.instrumental_audio) {
            return
        }
        if (mode !== "instrumental" && !this.has_vocals) {
            return
        }
        if (this.track_mode === mode) {
            return
        }

        this.track_mode = mode
        this.apply_track_gains()
        this.notify_change()
    }

    public toggle_track_mode = (): void => {
        if (!this.has_vocals) {
            return
        }
        const next_mode: TrackMode =
            this.track_mode === "instrumental" ? "both" : this.track_mode === "both" ? "vocals" : "instrumental"
        this.set_track_mode(next_mode)
    }

    public set_pitch_shift = (semitones: number): void => {
        const clamped = clamp_pitch_shift_semitones(semitones)
        if (this.pitch_shift_semitones === clamped) {
            return
        }

        this.pitch_shift_semitones = clamped
        if (this.audio_context) {
            this.apply_pitch_shift()
        } else if (clamped !== 0 && this.status === "ready") {
            void this.ensure_audio_graph()
        }
        this.notify_change()
    }

    public step_pitch_shift = (delta: number): void => {
        this.set_pitch_shift(this.pitch_shift_semitones + delta)
    }

    public reset_pitch_shift = (): void => {
        this.set_pitch_shift(0)
    }

    public play = async (): Promise<void> => {
        if (!this.instrumental_audio) {
            return
        }
        try {
            await this.ensure_audio_graph()
            this.apply_track_gains(true)
            this.apply_pitch_shift(true)

            const vocals_play = this.vocals_audio
                ? (() => {
                      this.vocals_audio.currentTime = this.instrumental_audio.currentTime
                      return this.vocals_audio.play().catch((err) => {
                          console.warn("[KaraokeController] Vocal track play failed:", err)
                      })
                  })()
                : null

            await this.instrumental_audio.play()
            if (vocals_play) {
                await vocals_play
            }

            this.is_playing = true
            this.notify_change()

            // If ear return is enabled and mic is not active, automatically activate mic for singing
            const pitch_snapshot = pitch_controller.get_snapshot()
            if (pitch_snapshot.is_monitor_enabled && !pitch_snapshot.is_listening) {
                void pitch_controller.start()
            }
        } catch (e) {
            console.error("[KaraokeController] Play failed:", e)
        }
    }

    public pause = (): void => {
        if (this.instrumental_audio) {
            this.instrumental_audio.pause()
        }
        if (this.vocals_audio) {
            this.vocals_audio.pause()
        }
        this.is_playing = false
        this.notify_change()
    }

    public toggle_play = (): void => {
        if (this.is_playing) {
            this.pause()
        } else {
            void this.play()
        }
    }

    public seek = (seconds: number): void => {
        if (!this.instrumental_audio) {
            return
        }
        this.instrumental_audio.currentTime = seconds
        if (this.vocals_audio) {
            this.vocals_audio.currentTime = seconds
        }
        this.reset_pitch_shifter_buffer()
        this.current_time = seconds
        this.notify_change()
    }
}

export const karaoke_controller = new KaraokeController()
