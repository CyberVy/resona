import "./globals.css"
import { useState } from "react"
import { Music, Mic } from "lucide-react"
import { ViewSwitcher } from "@/components"
import type { View } from "@/components"
import { LaunchAnimation } from "./LaunchAnimation"
import { PitchView } from "./PitchView"
import { LyricsView } from "./LyricsView"

type ActiveView = "pitch" | "sing"

export function App() {
    const [show_launch_animation, set_show_launch_animation] = useState(true)

    const views: View<ActiveView>[] = [
        {
            id: "pitch",
            icon: <Mic className="size-5" />,
            native_icon: "mic.fill",
            label: "Pitch",
            content: <PitchView />,
            keep_alive: true
        },
        {
            id: "sing",
            icon: <Music className="size-5" />,
            native_icon: "music.note",
            label: "Sing",
            content: <LyricsView />,
            keep_alive: true
        }
    ]

    return (
        <>
            <div
                {...(show_launch_animation ? { inert: true } : {})}
                className="min-h-screen bg-ui-fill-subtle text-ui-label-strong font-sans antialiased"
            >
                <ViewSwitcher<ActiveView>
                    id="main-view-switcher"
                    toolbar_layout="bottom-floating"
                    toolbar_hidden={show_launch_animation}
                    views={views}
                    default_active_view_id="pitch"
                    keep_alive_default={true}
                />
            </div>

            {show_launch_animation && <LaunchAnimation on_finish={() => set_show_launch_animation(false)} />}
        </>
    )
}
