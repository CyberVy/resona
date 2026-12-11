"use client"

import { HapticContainer } from "@/components"
import { join_classes } from "@/components/utils"

import type { ReactNode, Ref } from "react"

export type SegmentedOption<T extends string = string> = {
    value: T
    label: ReactNode
    disabled?: boolean
    title?: string
}

export type SegmentedControlProps<T extends string = string> = {
    options: readonly SegmentedOption<T>[]
    value: T
    on_change?: (value: T) => void
    size?: "sm" | "md"
    full_width?: boolean
    aria_label?: string
    className?: string
    ref?: Ref<HTMLDivElement>
}

/**
 * iOS UISegmentedControl-style selector with a muted capsule track and elevated active pill.
 */
function SegmentedControl<T extends string = string>({
    options,
    value,
    on_change,
    size = "sm",
    full_width = false,
    aria_label,
    className,
    ref
}: SegmentedControlProps<T>) {
    const padding_class = size === "sm" ? "px-3 py-1 text-xs" : "px-3.5 py-1.5 text-[13px]"

    return (
        <div
            ref={ref}
            role="radiogroup"
            aria-label={aria_label}
            className={join_classes(
                "inline-grid grid-flow-col auto-cols-fr items-center gap-0.5 rounded-[11px] bg-ui-fill-subtle p-0.5 border border-ui-separator",
                full_width && "grid w-full",
                className
            )}
        >
            {options.map((option) => {
                const is_selected = option.value === value
                return (
                    <button
                        key={option.value}
                        type="button"
                        role="radio"
                        aria-checked={is_selected}
                        disabled={option.disabled}
                        title={option.title}
                        onClick={() => {
                            if (!option.disabled && option.value !== value) {
                                on_change?.(option.value)
                            }
                        }}
                        className={join_classes(
                            "relative inline-flex items-center justify-center rounded-[9px] font-medium transition-all duration-150 select-none whitespace-nowrap",
                            padding_class,
                            option.disabled ? "opacity-35 cursor-not-allowed" : "cursor-pointer active:scale-[0.97]",
                            is_selected
                                ? "bg-white text-black shadow-[0_1px_3px_rgba(0,0,0,0.12),0_0.5px_1px_rgba(0,0,0,0.06)] dark:bg-white/18 dark:text-white dark:shadow-none"
                                : "text-ui-label-secondary hover:text-ui-label"
                        )}
                    >
                        <HapticContainer disabled={option.disabled}>
                            <span className="inline-flex items-center justify-center gap-1.5">{option.label}</span>
                        </HapticContainer>
                    </button>
                )
            })}
        </div>
    )
}

export { SegmentedControl }
