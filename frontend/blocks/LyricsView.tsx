import { Music } from "lucide-react"
import { useCallback } from "react"
import { EmptyState } from "@/components"
import { karaoke_controller, useKaraokeState } from "@/core/controllers"
import { NowPlayingHeader, SingTransportDeck, SongSearchAndControls } from "./SongSearchAndControls"

const LYRICS_FADE_MASK = "linear-gradient(to bottom, transparent 0%, black 14%, black 86%, transparent 100%)"

export function LyricsList() {
    const { lyrics, current_time } = useKaraokeState()
    const lyrics_batch_id = get_lyrics_batch_id(lyrics)

    // Find current active line index
    let active_index = -1
    for (let i = 0; i < lyrics.length; i++) {
        const line = lyrics[i]
        if (current_time >= line.start && current_time <= line.end) {
            active_index = i
            break
        } else if (current_time < line.start && active_index === -1 && i > 0) {
            active_index = i - 1
            break
        }
    }

    // Scroll active lyric smoothly into center of stage
    const attach_active_line = useCallback((node: HTMLButtonElement | null) => {
        if (node) {
            node.scrollIntoView({
                behavior: "smooth",
                block: "center"
            })
        }
    }, [])

    // Re-center active lyric when a hidden keep-alive tab becomes visible again
    const attach_container = useCallback((node: HTMLDivElement | null) => {
        if (!node) return

        let prev_height = node.getBoundingClientRect().height
        const scroll_active_into_view = () => {
            const active_line = node.querySelector<HTMLElement>("[data-active-lyric='true']")
            if (active_line) {
                active_line.scrollIntoView({
                    behavior: "smooth",
                    block: "center"
                })
            }
        }

        if (prev_height > 0) {
            scroll_active_into_view()
        }

        if (typeof ResizeObserver === "undefined") return

        const observer = new ResizeObserver((entries) => {
            const next_height = entries[0]?.contentRect.height ?? node.getBoundingClientRect().height
            if (prev_height === 0 && next_height > 0) {
                scroll_active_into_view()
            }
            prev_height = next_height
        })
        observer.observe(node)

        return () => {
            observer.disconnect()
        }
    }, [])

    if (lyrics.length === 0) {
        return (
            <EmptyState
                size="inline"
                icon={<Music className="size-6" />}
                title="No Synchronized Lyrics"
                className="flex-1 min-h-72"
            />
        )
    }

    return (
        <div
            ref={attach_container}
            style={{
                maskImage: LYRICS_FADE_MASK,
                WebkitMaskImage: LYRICS_FADE_MASK
            }}
            className="flex-1 min-h-[38vh] max-h-[54vh] overflow-y-auto px-2 py-20 flex flex-col gap-5 no-scrollbar"
        >
            {lyrics.map((line, idx) => {
                const is_active = idx === active_index
                const is_past = active_index !== -1 && idx < active_index
                return (
                    <button
                        key={`${lyrics_batch_id}-${line.start}-${idx}`}
                        ref={is_active ? attach_active_line : null}
                        type="button"
                        data-active-lyric={is_active ? "true" : undefined}
                        onClick={() => karaoke_controller.seek(line.start)}
                        className={`text-left text-[26px] sm:text-[32px] leading-[1.22] font-bold tracking-tight origin-left cursor-pointer transition-[opacity,transform] duration-300 ease-out select-none ${
                            is_active
                                ? "text-ui-label-strong opacity-100 scale-100"
                                : is_past
                                  ? "text-ui-label-strong opacity-20 hover:opacity-55 scale-[0.96]"
                                  : "text-ui-label-strong opacity-32 hover:opacity-65 scale-[0.96]"
                        }`}
                    >
                        {line.text}
                    </button>
                )
            })}
        </div>
    )
}

let next_lyrics_batch_id = 0
const lyrics_batch_ids = new WeakMap<object, number>()

function get_lyrics_batch_id(lyrics: object): number {
    let batch_id = lyrics_batch_ids.get(lyrics)
    if (batch_id === undefined) {
        batch_id = ++next_lyrics_batch_id
        lyrics_batch_ids.set(lyrics, batch_id)
    }
    return batch_id
}

export function LyricsView() {
    const { status } = useKaraokeState()

    if (status !== "ready") {
        return (
            <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-[calc(1.25rem+var(--ui-top-clearance))] sm:pt-[calc(2rem+var(--ui-top-clearance))] pb-32">
                <SongSearchAndControls />
            </div>
        )
    }

    return (
        <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-[calc(1rem+var(--ui-top-clearance))] sm:pt-[calc(1.5rem+var(--ui-top-clearance))] pb-28 min-h-[calc(100vh-var(--ui-safe-top))] flex flex-col justify-between gap-4">
            <NowPlayingHeader />
            <LyricsList />
            <SingTransportDeck />
        </div>
    )
}

export const SingView = LyricsView
export const KaraokeView = LyricsView
