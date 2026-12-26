import {
    AudioLines,
    ChevronRight,
    FileText,
    Headphones,
    ListMusic,
    LoaderCircle,
    Mic,
    Minus,
    Music,
    Pause,
    Play,
    Plus,
    RotateCcw,
    RotateCw,
    SlidersHorizontal,
    Upload,
    X
} from "lucide-react"
import { useRef, useState } from "react"
import { Button, button_effects, EmptyState, List, Modal, SectionHeader, Text } from "@/components"
import {
    DEMO_SONGS,
    karaoke_controller,
    MAX_PITCH_SHIFT_SEMITONES,
    MIN_PITCH_SHIFT_SEMITONES,
    pitch_controller,
    useKaraokeState,
    usePitchState
} from "@/core/controllers"
import type { TrackMode } from "@/core/controllers"
import { AudioMixerControls, SegmentedControl, Slider } from "../shared"

const AUDIO_FILE_ACCEPT = ".mp3,.wav,.m4a,.aac,.aiff"
const SKIP_SECONDS = 10
const INSET_LIST_SURFACE = "min-w-0 rounded-[20px] bg-ui-surface-elevated border border-ui-border"

function format_seconds(secs: number): string {
    if (isNaN(secs) || secs < 0) return "0:00"
    const m = Math.floor(secs / 60)
    const s = Math.floor(secs % 60)
    return `${m}:${s.toString().padStart(2, "0")}`
}

function AudioMixerModalButton() {
    const [is_open, set_is_open] = useState(false)

    return (
        <>
            <Button
                variant="secondary"
                size="icon"
                shape="pill"
                motion="glass"
                aria-label="Audio Mixer"
                onClick={() => set_is_open(true)}
                className="size-9 bg-ui-surface-elevated border-ui-border"
            >
                <SlidersHorizontal className="size-4" />
            </Button>

            <Modal
                open={is_open}
                on_close={() => set_is_open(false)}
                className="w-full max-w-md max-h-[82vh] overflow-hidden"
            >
                <div className="flex items-center justify-between px-5 py-4 border-b border-ui-separator">
                    <Text as="h2" variant="headline" weight="semibold">
                        Audio Mixer
                    </Text>
                    <Button
                        variant="secondary"
                        size="icon"
                        shape="pill"
                        aria-label="Close"
                        onClick={() => set_is_open(false)}
                        className="size-8"
                    >
                        <X className="size-4" />
                    </Button>
                </div>
                <div className="overflow-y-auto bg-ui-fill-subtle p-4 sm:p-5 no-scrollbar">
                    <AudioMixerControls />
                </div>
            </Modal>
        </>
    )
}

export function NowPlayingHeader() {
    const { meta } = useKaraokeState()
    const { is_listening, current_note, current_cents } = usePitchState()

    return (
        <header className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-3 min-w-0">
                <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-ui-surface-elevated border border-ui-border text-ui-label-secondary">
                    <Music className="size-5" />
                </div>
                <div className="min-w-0">
                    <Text as="h1" variant="headline" weight="bold" truncate>
                        {meta?.title || "Custom Track"}
                    </Text>
                    <Text as="div" variant="caption" tone="secondary" truncate>
                        {meta?.artist || "Local Audio"}
                    </Text>
                </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
                {is_listening && (
                    <div className="hidden sm:inline-flex items-center gap-1.5 rounded-full bg-ui-surface-elevated border border-ui-border px-2.5 py-1.5">
                        <span className="size-1.5 rounded-full bg-ui-label-strong animate-pulse" />
                        <Text variant="caption" weight="semibold" mono className="min-w-7 text-center">
                            {current_note || "—"}
                        </Text>
                        {current_note && (
                            <Text variant="footnote" tone="secondary" mono>
                                {current_cents > 0 ? `+${current_cents}c` : `${current_cents}c`}
                            </Text>
                        )}
                    </div>
                )}

                <AudioMixerModalButton />

                <Button
                    variant="secondary"
                    size="icon"
                    shape="pill"
                    motion="glass"
                    aria-label="Change Track"
                    title="Change Track"
                    onClick={() => karaoke_controller.unload_song()}
                    className="size-9 bg-ui-surface-elevated border-ui-border"
                >
                    <ListMusic className="size-4" />
                </Button>
            </div>
        </header>
    )
}

export function SingTransportDeck() {
    const { current_time, duration, is_playing, track_mode, has_vocals, pitch_shift_semitones } = useKaraokeState()
    const { is_monitor_enabled } = usePitchState()

    const safe_duration = duration > 0 ? duration : 0
    const remaining_time = Math.max(0, safe_duration - current_time)
    const is_key_shifted = pitch_shift_semitones !== 0
    const key_label =
        pitch_shift_semitones === 0
            ? "Original"
            : `${pitch_shift_semitones > 0 ? `+${pitch_shift_semitones}` : pitch_shift_semitones} st`

    const handle_skip = (delta: number) => {
        const next_time = Math.max(0, Math.min(safe_duration || current_time + delta, current_time + delta))
        karaoke_controller.seek(next_time)
    }

    const handle_mode_change = (mode: TrackMode) => {
        karaoke_controller.set_track_mode(mode)
    }

    return (
        <div className="rounded-[24px] bg-ui-surface-elevated border border-ui-border p-4 sm:p-5 flex flex-col gap-3.5">
            {/* Scrubber & Time Labels */}
            <div className="flex flex-col gap-0.5">
                <Slider
                    variant="scrubber"
                    aria_label="Playback position"
                    min={0}
                    max={safe_duration || 100}
                    step={0.1}
                    value={current_time}
                    on_change={(val) => karaoke_controller.seek(val)}
                />
                <div className="flex items-center justify-between px-0.5">
                    <Text variant="footnote" tone="tertiary" mono>
                        {format_seconds(current_time)}
                    </Text>
                    <Text variant="footnote" tone="tertiary" mono>
                        -{format_seconds(remaining_time)}
                    </Text>
                </div>
            </div>

            {/* Primary Transport Controls */}
            <div className="flex items-center justify-center gap-7">
                <Button
                    variant="ghost"
                    size="auto"
                    shape="pill"
                    motion="rubber"
                    click_effect={button_effects.spin(-360)}
                    aria-label="Back 10 seconds"
                    onClick={() => handle_skip(-SKIP_SECONDS)}
                    className="size-10 text-ui-label"
                >
                    <RotateCcw className="size-5" />
                </Button>

                <Button
                    variant="primary"
                    size="auto"
                    shape="pill"
                    motion="rubber"
                    click_effect={button_effects.bounce(1, 1.15)}
                    aria-label={is_playing ? "Pause" : "Play"}
                    onClick={() => karaoke_controller.toggle_play()}
                    className="size-13"
                >
                    {is_playing ? (
                        <Pause className="size-5.5 fill-current" />
                    ) : (
                        <Play className="size-5.5 translate-x-0.5 fill-current" />
                    )}
                </Button>

                <Button
                    variant="ghost"
                    size="auto"
                    shape="pill"
                    motion="rubber"
                    click_effect={button_effects.spin(360)}
                    aria-label="Forward 10 seconds"
                    onClick={() => handle_skip(SKIP_SECONDS)}
                    className="size-10 text-ui-label"
                >
                    <RotateCw className="size-5" />
                </Button>
            </div>

            {/* Track Mode & Ear Return */}
            <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-ui-separator">
                <SegmentedControl<TrackMode>
                    aria_label="Track Mode"
                    value={track_mode}
                    on_change={handle_mode_change}
                    className="flex-1 sm:flex-none"
                    options={[
                        { value: "instrumental", label: "Instrumental" },
                        { value: "both", label: "Both", disabled: !has_vocals },
                        { value: "vocals", label: "Vocals", disabled: !has_vocals }
                    ]}
                />

                <Button
                    variant={is_monitor_enabled ? "primary" : "secondary"}
                    size="auto"
                    shape="pill"
                    motion="glass"
                    aria-label={is_monitor_enabled ? "Disable Ear Return" : "Enable Ear Return"}
                    title="Ear Return"
                    onClick={() => void pitch_controller.toggle_monitor()}
                    className={`h-8 shrink-0 px-2.5 sm:px-3 text-xs font-medium ${
                        is_monitor_enabled ? "border border-transparent" : ""
                    }`}
                >
                    <span className="inline-flex items-center gap-1.5">
                        <Headphones className="size-3.5" />
                        <span className="hidden sm:inline">Monitor</span>
                    </span>
                </Button>
            </div>

            {/* Key Shift Stepper */}
            <div className="flex items-center justify-between gap-3 pt-2.5 border-t border-ui-separator">
                <Text variant="caption" weight="medium" tone="secondary">
                    Key
                </Text>

                <div className="inline-flex items-center gap-0.5 rounded-[11px] bg-ui-fill-subtle p-0.5 border border-ui-separator">
                    <Button
                        variant="ghost"
                        size="auto"
                        shape="rounded"
                        motion="rubber"
                        click_effect={button_effects.nudge(-3, 0)}
                        aria-label="Transpose down one semitone"
                        disabled={pitch_shift_semitones <= MIN_PITCH_SHIFT_SEMITONES}
                        onClick={() => karaoke_controller.step_pitch_shift(-1)}
                        className="size-7 rounded-[9px] text-ui-label"
                    >
                        <Minus className="size-3.5" />
                    </Button>

                    <Button
                        variant="unstyled"
                        size="auto"
                        shape="rounded"
                        aria-label="Reset key to original"
                        title={is_key_shifted ? "Tap to reset to original key" : "Original key"}
                        disabled={!is_key_shifted}
                        onClick={() => karaoke_controller.reset_pitch_shift()}
                        className={`h-7 min-w-18 px-2.5 rounded-[9px] text-xs font-medium transition-colors ${
                            is_key_shifted
                                ? "bg-ui-surface-elevated text-ui-label-strong shadow-ui-drop-xs"
                                : "text-ui-label-secondary cursor-default"
                        }`}
                    >
                        <Text variant="caption" weight={is_key_shifted ? "semibold" : "medium"} tone="inherit" mono>
                            {key_label}
                        </Text>
                    </Button>

                    <Button
                        variant="ghost"
                        size="auto"
                        shape="rounded"
                        motion="rubber"
                        click_effect={button_effects.nudge(3, 0)}
                        aria-label="Transpose up one semitone"
                        disabled={pitch_shift_semitones >= MAX_PITCH_SHIFT_SEMITONES}
                        onClick={() => karaoke_controller.step_pitch_shift(1)}
                        className="size-7 rounded-[9px] text-ui-label"
                    >
                        <Plus className="size-3.5" />
                    </Button>
                </div>
            </div>
        </div>
    )
}

export function SongSearchAndControls() {
    const { status, error } = useKaraokeState()

    const [inst_file, set_inst_file] = useState<File | null>(null)
    const [vocal_file, set_vocal_file] = useState<File | null>(null)
    const [lyrics_file, set_lyrics_file] = useState<File | null>(null)

    const inst_input_ref = useRef<HTMLInputElement | null>(null)
    const vocal_input_ref = useRef<HTMLInputElement | null>(null)
    const lyrics_input_ref = useRef<HTMLInputElement | null>(null)

    if (status === "ready") {
        return <SingTransportDeck />
    }

    const is_loading = status === "loading"

    const handle_load_custom = async () => {
        if (!inst_file) return
        await karaoke_controller.load_local_data({
            instrumental: inst_file,
            vocals: vocal_file,
            lyrics: lyrics_file
        })
    }

    const handle_load_demo = async (video_id?: string) => {
        if (is_loading) return
        await karaoke_controller.load_demo_song(video_id)
    }

    return (
        <div className="flex flex-col gap-6">
            {/* iOS Large Navigation Header */}
            <header className="flex items-center justify-between px-1">
                <Text as="h1" variant="title" weight="bold" className="text-[32px] leading-tight tracking-tight">
                    Sing
                </Text>
                <AudioMixerModalButton />
            </header>

            {is_loading ? (
                <div className="rounded-[24px] bg-ui-surface-elevated border border-ui-border">
                    <EmptyState
                        size="inline"
                        icon={<LoaderCircle className="size-5 animate-spin" />}
                        title="Loading Track"
                        glow
                        className="py-20"
                    />
                </div>
            ) : (
                <>
                    {status === "error" && error && (
                        <div className="rounded-2xl bg-ui-fill-subtle border border-ui-border px-4 py-3">
                            <Text variant="caption" tone="primary">
                                {error}
                            </Text>
                        </div>
                    )}

                    {/* Demo Tracks — Apple Music Inset Grouped List */}
                    <section className="flex flex-col gap-2">
                        <SectionHeader title="Demo" count={DEMO_SONGS.length} className="px-4" />
                        <List surface_class_name={INSET_LIST_SURFACE}>
                            {DEMO_SONGS.map((song) => (
                                <button
                                    key={song.video_id}
                                    type="button"
                                    onClick={() => void handle_load_demo(song.video_id)}
                                    className="group flex min-w-0 w-full items-center gap-3.5 px-4 py-3 text-left transition-colors hover:bg-ui-fill-faint active:bg-ui-fill-subtle cursor-pointer"
                                >
                                    <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-ui-fill-subtle border border-ui-separator text-ui-label-secondary transition-colors group-hover:text-ui-label-strong">
                                        <Music className="size-5" />
                                    </span>

                                    <span className="min-w-0 flex-1">
                                        <Text as="span" variant="body" weight="semibold" truncate className="block">
                                            {song.title}
                                        </Text>
                                        <Text
                                            as="span"
                                            variant="caption"
                                            tone="secondary"
                                            truncate
                                            className="mt-0.5 block"
                                        >
                                            {song.artist}
                                        </Text>
                                    </span>

                                    <span className="flex shrink-0 items-center gap-2 text-ui-label-tertiary">
                                        <Text variant="caption" tone="tertiary" mono>
                                            {format_seconds(song.duration)}
                                        </Text>
                                        <ChevronRight className="size-4" />
                                    </span>
                                </button>
                            ))}
                        </List>
                    </section>

                    {/* Local Files — iOS Settings Inset Grouped Picker */}
                    <section className="flex flex-col gap-2">
                        <SectionHeader title="Local Files" className="px-4" />
                        <List surface_class_name={INSET_LIST_SURFACE}>
                            {/* Instrumental */}
                            <div className="flex min-w-0 items-center justify-between gap-3 px-4 py-3">
                                <input
                                    ref={inst_input_ref}
                                    type="file"
                                    accept={AUDIO_FILE_ACCEPT}
                                    className="hidden"
                                    onChange={(e) => set_inst_file(e.target.files?.[0] || null)}
                                />
                                <button
                                    type="button"
                                    onClick={() => inst_input_ref.current?.click()}
                                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left cursor-pointer"
                                >
                                    <span className="flex items-center gap-3 shrink-0">
                                        <span className="flex size-7 items-center justify-center rounded-lg bg-ui-fill-subtle text-ui-label">
                                            <AudioLines className="size-3.5" />
                                        </span>
                                        <Text variant="body" weight="medium">
                                            Instrumental
                                        </Text>
                                    </span>
                                    <span className="flex min-w-0 items-center gap-1.5">
                                        <Text
                                            variant="caption"
                                            tone={inst_file ? "primary" : "tertiary"}
                                            truncate
                                            className="max-w-36 sm:max-w-56"
                                        >
                                            {inst_file ? inst_file.name : "Required"}
                                        </Text>
                                        {!inst_file && (
                                            <ChevronRight className="size-4 shrink-0 text-ui-label-tertiary" />
                                        )}
                                    </span>
                                </button>
                                {inst_file && (
                                    <button
                                        type="button"
                                        aria-label="Clear instrumental"
                                        onClick={() => {
                                            set_inst_file(null)
                                            if (inst_input_ref.current) inst_input_ref.current.value = ""
                                        }}
                                        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ui-fill-subtle text-ui-label-secondary hover:bg-ui-fill-hover cursor-pointer"
                                    >
                                        <X className="size-3" />
                                    </button>
                                )}
                            </div>

                            {/* Vocals */}
                            <div className="flex min-w-0 items-center justify-between gap-3 px-4 py-3">
                                <input
                                    ref={vocal_input_ref}
                                    type="file"
                                    accept={AUDIO_FILE_ACCEPT}
                                    className="hidden"
                                    onChange={(e) => set_vocal_file(e.target.files?.[0] || null)}
                                />
                                <button
                                    type="button"
                                    onClick={() => vocal_input_ref.current?.click()}
                                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left cursor-pointer"
                                >
                                    <span className="flex items-center gap-3 shrink-0">
                                        <span className="flex size-7 items-center justify-center rounded-lg bg-ui-fill-subtle text-ui-label">
                                            <Mic className="size-3.5" />
                                        </span>
                                        <Text variant="body" weight="medium">
                                            Vocals
                                        </Text>
                                    </span>
                                    <span className="flex min-w-0 items-center gap-1.5">
                                        <Text
                                            variant="caption"
                                            tone={vocal_file ? "primary" : "tertiary"}
                                            truncate
                                            className="max-w-36 sm:max-w-56"
                                        >
                                            {vocal_file ? vocal_file.name : "Optional"}
                                        </Text>
                                        {!vocal_file && (
                                            <ChevronRight className="size-4 shrink-0 text-ui-label-tertiary" />
                                        )}
                                    </span>
                                </button>
                                {vocal_file && (
                                    <button
                                        type="button"
                                        aria-label="Clear vocals"
                                        onClick={() => {
                                            set_vocal_file(null)
                                            if (vocal_input_ref.current) vocal_input_ref.current.value = ""
                                        }}
                                        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ui-fill-subtle text-ui-label-secondary hover:bg-ui-fill-hover cursor-pointer"
                                    >
                                        <X className="size-3" />
                                    </button>
                                )}
                            </div>

                            {/* Lyrics */}
                            <div className="flex min-w-0 items-center justify-between gap-3 px-4 py-3">
                                <input
                                    ref={lyrics_input_ref}
                                    type="file"
                                    accept=".lrc,.json,text/plain"
                                    className="hidden"
                                    onChange={(e) => set_lyrics_file(e.target.files?.[0] || null)}
                                />
                                <button
                                    type="button"
                                    onClick={() => lyrics_input_ref.current?.click()}
                                    className="flex min-w-0 flex-1 items-center justify-between gap-3 text-left cursor-pointer"
                                >
                                    <span className="flex items-center gap-3 shrink-0">
                                        <span className="flex size-7 items-center justify-center rounded-lg bg-ui-fill-subtle text-ui-label">
                                            <FileText className="size-3.5" />
                                        </span>
                                        <Text variant="body" weight="medium">
                                            Lyrics
                                        </Text>
                                    </span>
                                    <span className="flex min-w-0 items-center gap-1.5">
                                        <Text
                                            variant="caption"
                                            tone={lyrics_file ? "primary" : "tertiary"}
                                            truncate
                                            className="max-w-36 sm:max-w-56"
                                        >
                                            {lyrics_file ? lyrics_file.name : ".lrc / .json"}
                                        </Text>
                                        {!lyrics_file && (
                                            <ChevronRight className="size-4 shrink-0 text-ui-label-tertiary" />
                                        )}
                                    </span>
                                </button>
                                {lyrics_file && (
                                    <button
                                        type="button"
                                        aria-label="Clear lyrics"
                                        onClick={() => {
                                            set_lyrics_file(null)
                                            if (lyrics_input_ref.current) lyrics_input_ref.current.value = ""
                                        }}
                                        className="flex size-6 shrink-0 items-center justify-center rounded-full bg-ui-fill-subtle text-ui-label-secondary hover:bg-ui-fill-hover cursor-pointer"
                                    >
                                        <X className="size-3" />
                                    </button>
                                )}
                            </div>
                        </List>

                        <Button
                            variant="primary"
                            size="auto"
                            shape="pill"
                            onClick={() => void handle_load_custom()}
                            disabled={!inst_file}
                            className="mt-2 h-11 w-full text-sm font-semibold"
                        >
                            <span className="inline-flex items-center gap-2">
                                <Upload className="size-4" />
                                <span>Open Track</span>
                            </span>
                        </Button>
                    </section>
                </>
            )}
        </div>
    )
}
