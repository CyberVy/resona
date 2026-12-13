import { Check, ChevronDown, Headphones, Mic, Volume2, VolumeX } from "lucide-react"
import { List, SectionHeader, Select, Switch, Text } from "@/components"
import { pitch_controller, usePitchState } from "@/core/controllers"
import type { ChannelMode } from "@/core/controllers"
import { SegmentedControl } from "./SegmentedControl"
import { Slider } from "./Slider"

const CHANNEL_OPTIONS = [
    { value: "mono", label: "Mono" },
    { value: "left", label: "Left" },
    { value: "right", label: "Right" },
    { value: "stereo", label: "Stereo" }
] as const

const INSET_LIST_SURFACE =
    "min-w-0 rounded-[20px] bg-white dark:bg-[#1a1a1a] border border-black/[0.06] dark:border-white/[0.08]"

function format_db(db: number): string {
    return `${db > 0 ? `+${db}` : db} dB`
}

export function AudioMixerControls() {
    const {
        is_monitor_enabled,
        monitor_volume,
        reverb_mix,
        eq_low_db,
        eq_mid_db,
        eq_high_db,
        selected_device_id,
        audio_input_devices,
        channel_mode
    } = usePitchState()

    const has_eq_changes = eq_low_db !== 0 || eq_mid_db !== 0 || eq_high_db !== 0

    const reset_eq = () => {
        pitch_controller.set_eq_gain("low", 0)
        pitch_controller.set_eq_gain("mid", 0)
        pitch_controller.set_eq_gain("high", 0)
    }

    return (
        <div className="flex flex-col gap-6">
            {/* Input & Monitoring — iOS Inset Grouped Section */}
            <section className="flex flex-col gap-2">
                <SectionHeader title="Input & Monitor" className="px-4" />
                <List surface_class_name={INSET_LIST_SURFACE}>
                    {audio_input_devices.length > 0 && (
                        <div className="flex min-w-0 items-center justify-between gap-3 px-4 py-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-ui-fill-subtle text-ui-label">
                                    <Mic className="size-3.5" />
                                </span>
                                <Text variant="body" weight="medium">
                                    Microphone
                                </Text>
                            </div>
                            <Select
                                aria_label="Microphone"
                                value={selected_device_id ?? undefined}
                                on_change={(device_id) => void pitch_controller.select_device(device_id)}
                                placeholder="Default"
                                position="bottom-right"
                                indicator={<ChevronDown className="size-3.5 text-ui-label-tertiary" />}
                                selected_indicator={<Check className="size-3.5" />}
                                trigger_class_name="border-0 bg-transparent hover:bg-ui-fill-subtle px-2 py-1 text-xs text-ui-label-secondary max-w-44 sm:max-w-60"
                                menu_class_name="max-w-64 sm:max-w-72"
                                options={audio_input_devices.map((device) => ({
                                    value: device.device_id,
                                    label: device.label
                                }))}
                            />
                        </div>
                    )}

                    <div className="flex min-w-0 items-center justify-between gap-3 px-4 py-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-ui-fill-subtle text-ui-label">
                                <Headphones className="size-3.5" />
                            </span>
                            <Text variant="body" weight="medium">
                                Ear Return
                            </Text>
                        </div>
                        <Switch
                            checked={is_monitor_enabled}
                            on_change={(checked) => void pitch_controller.set_monitor_enabled(checked)}
                        />
                    </div>

                    <div className="flex min-w-0 flex-col gap-2.5 px-4 py-3">
                        <div className="flex items-center justify-between gap-3">
                            <Text variant="body" weight="medium">
                                Channel
                            </Text>
                            <SegmentedControl<ChannelMode>
                                aria_label="Channel Mode"
                                value={channel_mode}
                                on_change={(mode) => pitch_controller.set_channel_mode(mode)}
                                options={CHANNEL_OPTIONS}
                            />
                        </div>
                    </div>

                    <div className="min-w-0 px-4 py-3">
                        <div
                            className={`flex flex-col gap-1 transition-opacity duration-200 ${
                                is_monitor_enabled ? "opacity-100" : "opacity-40"
                            }`}
                        >
                            <div className="flex items-center justify-between">
                                <span className="inline-flex items-center gap-2 text-ui-label">
                                    {monitor_volume === 0 || !is_monitor_enabled ? (
                                        <VolumeX className="size-3.5 text-ui-label-secondary" />
                                    ) : (
                                        <Volume2 className="size-3.5 text-ui-label-secondary" />
                                    )}
                                    <Text variant="body" weight="medium">
                                        Monitor Level
                                    </Text>
                                </span>
                                <Text variant="caption" tone="secondary" mono>
                                    {Math.round(monitor_volume * 100)}%
                                </Text>
                            </div>
                            <Slider
                                aria_label="Monitor Level"
                                min={0}
                                max={100}
                                step={1}
                                value={Math.round(monitor_volume * 100)}
                                on_change={(val) => pitch_controller.set_monitor_volume(val / 100)}
                            />
                        </div>
                    </div>
                </List>
            </section>

            {/* Vocal Effects — iOS Inset Grouped Section */}
            <section className="flex flex-col gap-2">
                <SectionHeader
                    title="Vocal Effects"
                    action_label={has_eq_changes ? "Reset EQ" : undefined}
                    on_action={has_eq_changes ? reset_eq : undefined}
                    className="px-4"
                />
                <List
                    surface_class_name={`${INSET_LIST_SURFACE} transition-opacity duration-200 ${
                        is_monitor_enabled ? "opacity-100" : "opacity-45"
                    }`}
                >
                    <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
                        <div className="flex items-center justify-between">
                            <Text variant="body" weight="medium">
                                Reverb
                            </Text>
                            <Text variant="caption" tone="secondary" mono>
                                {Math.round(reverb_mix * 100)}%
                            </Text>
                        </div>
                        <Slider
                            aria_label="Reverb"
                            min={0}
                            max={100}
                            step={1}
                            value={Math.round(reverb_mix * 100)}
                            on_change={(val) => pitch_controller.set_reverb_mix(val / 100)}
                        />
                    </div>

                    <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
                        <div className="flex items-center justify-between">
                            <Text variant="body" weight="medium">
                                Low
                            </Text>
                            <Text variant="caption" tone="secondary" mono>
                                {format_db(eq_low_db)}
                            </Text>
                        </div>
                        <Slider
                            aria_label="Low EQ"
                            min={-12}
                            max={6}
                            step={1}
                            origin={0}
                            value={eq_low_db}
                            on_change={(val) => pitch_controller.set_eq_gain("low", val)}
                        />
                    </div>

                    <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
                        <div className="flex items-center justify-between">
                            <Text variant="body" weight="medium">
                                Mid
                            </Text>
                            <Text variant="caption" tone="secondary" mono>
                                {format_db(eq_mid_db)}
                            </Text>
                        </div>
                        <Slider
                            aria_label="Mid EQ"
                            min={-12}
                            max={12}
                            step={1}
                            origin={0}
                            value={eq_mid_db}
                            on_change={(val) => pitch_controller.set_eq_gain("mid", val)}
                        />
                    </div>

                    <div className="flex min-w-0 flex-col gap-1 px-4 py-3">
                        <div className="flex items-center justify-between">
                            <Text variant="body" weight="medium">
                                High
                            </Text>
                            <Text variant="caption" tone="secondary" mono>
                                {format_db(eq_high_db)}
                            </Text>
                        </div>
                        <Slider
                            aria_label="High EQ"
                            min={-12}
                            max={12}
                            step={1}
                            origin={0}
                            value={eq_high_db}
                            on_change={(val) => pitch_controller.set_eq_gain("high", val)}
                        />
                    </div>
                </List>
            </section>
        </div>
    )
}
