import { useSyncExternalStore } from "react"
import { pitch_controller, type PitchSnapshot } from "./pitch.controller"
import { karaoke_controller, type KaraokeSnapshot } from "./karaoke.controller"

export { PitchController, pitch_controller } from "./pitch.controller"
export type { PitchPoint, AudioInputDevice, ChannelMode, EqBand, PitchSnapshot } from "./pitch.controller"

export {
    DEMO_SONGS,
    MAX_PITCH_SHIFT_SEMITONES,
    MIN_PITCH_SHIFT_SEMITONES,
    KaraokeController,
    karaoke_controller
} from "./karaoke.controller"
export type {
    LyricLine,
    DemoSongInfo,
    TrackMode,
    SongMetadata,
    KaraokeSnapshot,
    LoadLocalSongOptions
} from "./karaoke.controller"

export function usePitchState(): PitchSnapshot {
    return useSyncExternalStore(
        pitch_controller.subscribe,
        pitch_controller.get_snapshot,
        pitch_controller.get_snapshot
    )
}

export function useKaraokeState(): KaraokeSnapshot {
    return useSyncExternalStore(
        karaoke_controller.subscribe,
        karaoke_controller.get_snapshot,
        karaoke_controller.get_snapshot
    )
}
