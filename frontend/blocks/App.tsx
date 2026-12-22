import "./globals.css"
import { useState } from "react"
import { Music, Mic } from "lucide-react"
import { ScreenSwitcher } from "@/components"
import type { ScreenSwitcherItem } from "@/components"
import { LaunchAnimation } from "./LaunchAnimation"
import { PitchScreen } from "./pitch"
import { SingScreen } from "./sing"

type ActiveScreen = "pitch" | "sing"

export function App() {
    const [show_launch_animation, set_show_launch_animation] = useState(true)

    const screens: ScreenSwitcherItem<ActiveScreen>[] = [
        {
            id: "pitch",
            icon: <Mic className="size-5" />,
            native_icon: "mic.fill",
            label: "Pitch",
            content: <PitchScreen />,
            keep_alive: true
        },
        {
            id: "sing",
            icon: <Music className="size-5" />,
            native_icon: "music.note",
            label: "Sing",
            content: <SingScreen />,
            keep_alive: true
        }
    ]

    return (
        <>
            <div
                {...(show_launch_animation ? { inert: true } : {})}
                className="min-h-screen bg-ui-fill-subtle text-ui-label-strong font-sans antialiased"
            >
                <ScreenSwitcher<ActiveScreen>
                    id="main-screen-switcher"
                    toolbar_layout="bottom-floating"
                    toolbar_hidden={show_launch_animation}
                    screens={screens}
                    default_active_screen_id="pitch"
                    keep_alive_default={true}
                />
            </div>

            {show_launch_animation && <LaunchAnimation on_finish={() => set_show_launch_animation(false)} />}
        </>
    )
}
