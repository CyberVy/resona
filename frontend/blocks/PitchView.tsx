import { Text } from "@/components"
import { usePitchState } from "@/core/controllers"
import { AudioMixerControls } from "./AudioMixerControls"
import { PitchVisualizer } from "./PitchVisualizer"

export function PitchView() {
    const { is_listening } = usePitchState()

    return (
        <div className="w-full max-w-2xl mx-auto px-4 sm:px-6 pt-[calc(1.25rem+var(--ui-top-clearance))] sm:pt-[calc(2rem+var(--ui-top-clearance))] pb-32 flex flex-col gap-6">
            {/* iOS Large Navigation Header */}
            <header className="flex items-center justify-between px-1">
                <Text as="h1" variant="title" weight="bold" className="text-[32px] leading-tight tracking-tight">
                    Pitch
                </Text>

                {is_listening && (
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-ui-fill-subtle border border-ui-separator px-2.5 py-1">
                        <span className="size-1.5 rounded-full bg-ui-label-strong animate-pulse" />
                        <Text variant="footnote" weight="medium" tone="secondary">
                            Live
                        </Text>
                    </span>
                )}
            </header>

            <PitchVisualizer />
            <AudioMixerControls />
        </div>
    )
}
