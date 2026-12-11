"use client"

import { join_classes } from "@/components/utils"

import type { Ref } from "react"

export type SliderVariant = "standard" | "scrubber"

export type SliderProps = {
    value: number
    min?: number
    max?: number
    step?: number
    origin?: number
    variant?: SliderVariant
    disabled?: boolean
    aria_label?: string
    title?: string
    on_change?: (value: number) => void
    className?: string
    ref?: Ref<HTMLDivElement>
}

function clamp_ratio(value: number, min: number, max: number): number {
    if (max <= min) return 0
    return Math.max(0, Math.min(1, (value - min) / (max - min)))
}

/**
 * Tactile iOS-style slider built over a native range input for full keyboard,
 * touch, and accessibility support. Stops touch propagation so horizontal drags
 * inside a swipeable ViewSwitcher never trigger view transitions.
 */
function Slider({
    value,
    min = 0,
    max = 100,
    step = 1,
    origin,
    variant = "standard",
    disabled = false,
    aria_label,
    title,
    on_change,
    className,
    ref
}: SliderProps) {
    const ratio = clamp_ratio(value, min, max)
    const has_origin = origin !== undefined && origin > min && origin < max
    const origin_ratio = has_origin ? clamp_ratio(origin, min, max) : 0
    const fill_left = has_origin ? Math.min(origin_ratio, ratio) * 100 : 0
    const fill_width = has_origin ? Math.abs(ratio - origin_ratio) * 100 : ratio * 100
    const thumb_percent = ratio * 100

    const is_scrubber = variant === "scrubber"

    return (
        <div
            ref={ref}
            onTouchStart={(event) => event.stopPropagation()}
            onTouchMove={(event) => event.stopPropagation()}
            className={join_classes(
                "group relative flex w-full items-center select-none touch-none",
                is_scrubber ? "h-7" : "h-8",
                disabled ? "opacity-40 pointer-events-none" : "cursor-pointer",
                className
            )}
        >
            {/* Visual track */}
            <div
                aria-hidden="true"
                className={join_classes(
                    "relative w-full overflow-hidden rounded-full bg-ui-fill-hover transition-transform duration-150 ease-out",
                    is_scrubber ? "h-1.5 group-hover:scale-y-125 group-active:scale-y-150" : "h-1"
                )}
            >
                <div
                    className="absolute inset-y-0 rounded-full bg-ui-fill-solid"
                    style={{
                        left: `${fill_left}%`,
                        width: `${fill_width}%`
                    }}
                />
            </div>

            {/* Center / origin reference tick for bipolar sliders (e.g., 0 dB EQ) */}
            {has_origin && (
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-ui-border-strong"
                    style={{ left: `${origin_ratio * 100}%` }}
                />
            )}

            {/* Tactile thumb (standard iOS slider) */}
            {!is_scrubber && (
                <span
                    aria-hidden="true"
                    className={join_classes(
                        "pointer-events-none absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full",
                        "bg-ui-switch-thumb border border-black/10 dark:border-white/15",
                        "shadow-[0_1px_4px_rgba(0,0,0,0.22),0_0.5px_1px_rgba(0,0,0,0.12)]",
                        "transition-transform duration-150 ease-out group-active:scale-110"
                    )}
                    style={{ left: `${thumb_percent}%` }}
                />
            )}

            {/* Native accessible input layer */}
            <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                disabled={disabled}
                aria-label={aria_label}
                title={title}
                onChange={(event) => on_change?.(Number(event.target.value))}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0 m-0"
            />
        </div>
    )
}

export { Slider }
