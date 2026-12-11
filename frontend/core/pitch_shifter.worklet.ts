import {
    MAX_PITCH_SHIFT_SEMITONES,
    MIN_PITCH_SHIFT_SEMITONES,
    PitchShifterChannel,
    semitones_to_pitch_ratio
} from "@core/pitch_shifter"

interface AudioParamDescriptor {
    name: string
    defaultValue?: number
    minValue?: number
    maxValue?: number
    automationRate?: "a-rate" | "k-rate"
}

declare class AudioWorkletProcessor {
    readonly port: MessagePort
    constructor(options?: AudioWorkletNodeOptions)
    process(inputs: Float32Array[][], outputs: Float32Array[][], parameters: Record<string, Float32Array>): boolean
}

declare function registerProcessor(name: string, processor_ctor: new () => AudioWorkletProcessor): void

class PitchShifterWorkletProcessor extends AudioWorkletProcessor {
    private channels: PitchShifterChannel[] = []
    private was_active = false

    static get parameterDescriptors(): AudioParamDescriptor[] {
        return [
            {
                name: "semitones",
                defaultValue: 0,
                minValue: MIN_PITCH_SHIFT_SEMITONES,
                maxValue: MAX_PITCH_SHIFT_SEMITONES,
                automationRate: "k-rate"
            }
        ]
    }

    constructor() {
        super()
        this.port.onmessage = (event: MessageEvent<{ type?: string }>) => {
            if (event.data?.type === "reset") {
                for (const channel of this.channels) {
                    channel.reset()
                }
            }
        }
    }

    public override process(
        inputs: Float32Array[][],
        outputs: Float32Array[][],
        parameters: Record<string, Float32Array>
    ): boolean {
        const input = inputs[0]
        const output = outputs[0]
        if (!output || output.length === 0) {
            return true
        }

        if (!input || input.length === 0) {
            for (let ch = 0; ch < output.length; ch++) {
                output[ch].fill(0)
            }
            return true
        }

        const semitones = parameters.semitones?.[0] ?? 0
        if (Math.abs(semitones) < 0.001) {
            if (this.was_active) {
                for (const channel of this.channels) {
                    channel.reset()
                }
                this.was_active = false
            }
            for (let ch = 0; ch < output.length; ch++) {
                const src = input[ch] ?? input[0]
                if (src) {
                    output[ch].set(src)
                } else {
                    output[ch].fill(0)
                }
            }
            return true
        }

        this.was_active = true
        const ratio = semitones_to_pitch_ratio(semitones)

        while (this.channels.length < output.length) {
            this.channels.push(new PitchShifterChannel())
        }

        for (let ch = 0; ch < output.length; ch++) {
            const src = input[ch] ?? input[0]
            if (src) {
                this.channels[ch].process_block(src, output[ch], ratio)
            } else {
                output[ch].fill(0)
            }
        }

        return true
    }
}

registerProcessor("resona-pitch-shifter", PitchShifterWorkletProcessor)
