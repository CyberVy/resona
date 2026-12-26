import { Headphones, Mic, MicOff } from "lucide-react"
import { useCallback } from "react"
import { Button, Text } from "@/components"
import { pitch_controller, usePitchState } from "@/core/controllers"

const MIN_MIDI = 36 // C2
const MAX_MIDI = 81 // A5
const HISTORY_WINDOW = 120
const REFERENCE_NOTES = [
    { midi: 72, label: "C5" },
    { midi: 67, label: "G4" },
    { midi: 60, label: "C4" },
    { midi: 55, label: "G3" },
    { midi: 48, label: "C3" }
] as const

const CENTS_TICKS = Array.from({ length: 21 }, (_, idx) => idx - 10)

function split_note_parts(full_name: string | null): { letter: string; octave: string } {
    if (!full_name) {
        return { letter: "—", octave: "" }
    }
    const match = full_name.match(/^([A-G]#?)(-?\d+)$/)
    if (!match) {
        return { letter: full_name, octave: "" }
    }
    return { letter: match[1], octave: match[2] }
}

export function PitchVisualizer() {
    const { is_listening, is_monitor_enabled, current_pitch, current_note, current_cents, error_message } =
        usePitchState()

    // Direct 60 FPS high-DPI Canvas rendering loop independent of React renders
    const attach_canvas = useCallback((canvas: HTMLCanvasElement | null) => {
        if (!canvas) {
            return
        }

        const ctx = canvas.getContext("2d")
        if (!ctx) {
            return
        }

        let ink_color = getComputedStyle(canvas).color
        const dark_mode_media_query = window.matchMedia("(prefers-color-scheme: dark)")
        const handle_color_scheme_change = () => {
            ink_color = getComputedStyle(canvas).color
        }
        dark_mode_media_query.addEventListener("change", handle_color_scheme_change)

        let css_width = canvas.clientWidth || 600
        let css_height = canvas.clientHeight || 160

        const sync_canvas_size = () => {
            const dpr = Math.min(window.devicePixelRatio || 1, 2)
            css_width = canvas.clientWidth || 600
            css_height = canvas.clientHeight || 160
            const next_w = Math.round(css_width * dpr)
            const next_h = Math.round(css_height * dpr)
            if (canvas.width !== next_w || canvas.height !== next_h) {
                canvas.width = next_w
                canvas.height = next_h
            }
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        }

        sync_canvas_size()

        const resize_observer =
            typeof ResizeObserver !== "undefined"
                ? new ResizeObserver(() => {
                      sync_canvas_size()
                  })
                : null
        resize_observer?.observe(canvas)

        let anim_id = 0

        const midi_to_y = (midi: number): number => {
            const normalized = 1 - Math.max(0, Math.min(1, (midi - MIN_MIDI) / (MAX_MIDI - MIN_MIDI)))
            return 16 + normalized * (css_height - 32)
        }

        const render = () => {
            ctx.clearRect(0, 0, css_width, css_height)

            // Reference pitch lines & delicate note labels
            ctx.font = "500 10px ui-monospace, SFMono-Regular, Menlo, monospace"
            ctx.textBaseline = "middle"
            ctx.strokeStyle = ink_color
            ctx.fillStyle = ink_color
            ctx.lineWidth = 1

            for (const ref_note of REFERENCE_NOTES) {
                const y = Math.round(midi_to_y(ref_note.midi)) + 0.5
                ctx.globalAlpha = 0.07
                ctx.beginPath()
                ctx.moveTo(32, y)
                ctx.lineTo(css_width - 12, y)
                ctx.stroke()

                ctx.globalAlpha = 0.3
                ctx.fillText(ref_note.label, 10, y)
            }

            const history = pitch_controller.get_pitch_history()
            if (history.length >= 2) {
                const plot_left = 36
                const plot_width = Math.max(40, css_width - plot_left - 14)
                const step_x = plot_width / HISTORY_WINDOW
                const start_idx = Math.max(0, history.length - HISTORY_WINDOW)

                const points: Array<{ x: number; y: number }> = []
                for (let i = start_idx; i < history.length; i++) {
                    const pt = history[i]
                    const x = plot_left + (i - start_idx) * step_x
                    const midi = 69 + 12 * Math.log2(pt.pitch_hz / 440)
                    points.push({ x, y: midi_to_y(midi) })
                }

                // Subtle vertical gradient fill under pitch contour
                const gradient = ctx.createLinearGradient(0, 12, 0, css_height)
                gradient.addColorStop(0, ink_color)
                gradient.addColorStop(1, "transparent")

                ctx.beginPath()
                ctx.moveTo(points[0].x, css_height)
                ctx.lineTo(points[0].x, points[0].y)
                for (let i = 1; i < points.length; i++) {
                    const prev = points[i - 1]
                    const curr = points[i]
                    const mid_x = (prev.x + curr.x) / 2
                    const mid_y = (prev.y + curr.y) / 2
                    ctx.quadraticCurveTo(prev.x, prev.y, mid_x, mid_y)
                }
                const last = points[points.length - 1]
                ctx.lineTo(last.x, last.y)
                ctx.lineTo(last.x, css_height)
                ctx.closePath()
                ctx.fillStyle = gradient
                ctx.globalAlpha = 0.08
                ctx.fill()

                // Crisp smoothed pitch line
                ctx.strokeStyle = ink_color
                ctx.globalAlpha = 0.9
                ctx.lineWidth = 2.25
                ctx.lineJoin = "round"
                ctx.lineCap = "round"
                ctx.beginPath()
                ctx.moveTo(points[0].x, points[0].y)
                for (let i = 1; i < points.length; i++) {
                    const prev = points[i - 1]
                    const curr = points[i]
                    const mid_x = (prev.x + curr.x) / 2
                    const mid_y = (prev.y + curr.y) / 2
                    ctx.quadraticCurveTo(prev.x, prev.y, mid_x, mid_y)
                }
                ctx.lineTo(last.x, last.y)
                ctx.stroke()

                // Leading cursor ring & dot
                ctx.fillStyle = ink_color
                ctx.globalAlpha = 0.16
                ctx.beginPath()
                ctx.arc(last.x, last.y, 8, 0, Math.PI * 2)
                ctx.fill()

                ctx.globalAlpha = 1
                ctx.beginPath()
                ctx.arc(last.x, last.y, 3.5, 0, Math.PI * 2)
                ctx.fill()
            }

            ctx.globalAlpha = 1
            anim_id = requestAnimationFrame(render)
        }

        anim_id = requestAnimationFrame(render)
        return () => {
            cancelAnimationFrame(anim_id)
            resize_observer?.disconnect()
            dark_mode_media_query.removeEventListener("change", handle_color_scheme_change)
        }
    }, [])

    const toggle_mic = () => {
        if (is_listening) {
            pitch_controller.stop()
        } else {
            void pitch_controller.start()
        }
    }

    const { letter, octave } = split_note_parts(current_note)
    const clamped_cents = Math.max(-50, Math.min(50, current_cents))
    const cents_percent = ((clamped_cents + 50) / 100) * 100
    const is_in_tune = current_pitch !== null && Math.abs(current_cents) <= 8

    return (
        <div className="overflow-hidden rounded-[24px] bg-ui-surface-elevated border border-ui-border">
            {/* Hero Tuner Readout */}
            <div className="flex flex-col items-center px-6 pt-7 pb-5">
                {/* Primary Note Display */}
                <div className="flex items-baseline justify-center h-18 select-none">
                    <span
                        className={`text-[64px] leading-none font-bold tracking-tight tabular-nums transition-opacity duration-150 ${
                            current_note ? "text-ui-label-strong opacity-100" : "text-ui-label-tertiary opacity-45"
                        }`}
                    >
                        {letter}
                    </span>
                    {octave && (
                        <span className="ml-0.5 text-[28px] leading-none font-semibold text-ui-label-secondary tabular-nums">
                            {octave}
                        </span>
                    )}
                </div>

                {/* Frequency & Cents Telemetry (fixed geometry, opacity-toggled) */}
                <div
                    className={`mt-2 flex items-center justify-center gap-3 h-5 transition-opacity duration-150 ${
                        current_pitch ? "opacity-100" : "opacity-0"
                    }`}
                >
                    <Text variant="caption" tone="secondary" mono className="w-20 text-right">
                        {current_pitch ? `${current_pitch.toFixed(1)} Hz` : "0.0 Hz"}
                    </Text>
                    <span className="h-3 w-px bg-ui-border" aria-hidden="true" />
                    <Text
                        variant="caption"
                        weight={is_in_tune ? "semibold" : "normal"}
                        tone={is_in_tune ? "primary" : "secondary"}
                        mono
                        className="w-20 text-left"
                    >
                        {current_pitch ? `${current_cents > 0 ? `+${current_cents}` : current_cents} cents` : "0 cents"}
                    </Text>
                </div>

                {/* iOS Precision Cents Scale */}
                <div className="relative mt-5 w-full max-w-xs h-7 flex items-center" aria-hidden="true">
                    <div className="flex w-full items-center justify-between">
                        {CENTS_TICKS.map((tick) => {
                            const is_center = tick === 0
                            const is_major = tick % 5 === 0
                            return (
                                <span
                                    key={tick}
                                    className={`w-px rounded-full ${
                                        is_center
                                            ? "h-5 bg-ui-label-strong opacity-50"
                                            : is_major
                                              ? "h-3 bg-ui-label-secondary opacity-35"
                                              : "h-1.5 bg-ui-label-tertiary opacity-35"
                                    }`}
                                />
                            )
                        })}
                    </div>

                    {/* GPU-composited sliding indicator (pure transform, zero layout reflow) */}
                    <div
                        className={`pointer-events-none absolute inset-0 transition-opacity duration-150 ${
                            current_pitch ? "opacity-100" : "opacity-0"
                        }`}
                    >
                        <div
                            className="absolute inset-0 transition-transform duration-100 ease-out will-change-transform"
                            style={{
                                transform: `translate3d(${cents_percent - 50}%, 0, 0)`
                            }}
                        >
                            <span className="absolute left-1/2 top-1/2 h-6 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ui-label-strong" />
                        </div>
                    </div>
                </div>
            </div>

            {/* High-DPI Pitch Contour Canvas */}
            <div className="relative w-full h-40 sm:h-44 border-t border-ui-separator bg-ui-fill-subtle">
                <canvas ref={attach_canvas} className="w-full h-full block text-ui-label-strong" />
                {!is_listening && (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <Text variant="caption" tone="tertiary">
                            Tap Start to track pitch
                        </Text>
                    </div>
                )}
            </div>

            {/* Transport Controls Bar */}
            <div className="flex flex-col gap-2.5 px-4 py-3.5 border-t border-ui-separator">
                <div className="flex items-center gap-2.5">
                    <Button
                        variant={is_listening ? "secondary" : "primary"}
                        size="auto"
                        shape="pill"
                        motion="rubber"
                        onClick={toggle_mic}
                        className="flex-1 h-11 px-5 text-sm font-semibold"
                    >
                        <span className="inline-flex items-center gap-2">
                            {is_listening ? (
                                <>
                                    <span className="size-2 rounded-full bg-ui-label-strong animate-pulse" />
                                    <Mic className="size-4" />
                                    <span>Stop</span>
                                </>
                            ) : (
                                <>
                                    <MicOff className="size-4" />
                                    <span>Start Mic</span>
                                </>
                            )}
                        </span>
                    </Button>

                    <Button
                        variant={is_monitor_enabled ? "primary" : "secondary"}
                        size="auto"
                        shape="pill"
                        motion="glass"
                        onClick={() => void pitch_controller.toggle_monitor()}
                        aria-label={is_monitor_enabled ? "Disable Ear Return" : "Enable Ear Return"}
                        className={`h-11 px-4 text-xs font-semibold ${
                            is_monitor_enabled ? "border border-transparent" : ""
                        }`}
                    >
                        <span className="inline-flex items-center gap-1.5">
                            <Headphones className="size-4" />
                            <span>Monitor</span>
                        </span>
                    </Button>
                </div>

                {error_message && (
                    <div className="rounded-xl bg-ui-fill-subtle px-3 py-2 text-center">
                        <Text variant="caption" tone="secondary">
                            {error_message}
                        </Text>
                    </div>
                )}
            </div>
        </div>
    )
}
