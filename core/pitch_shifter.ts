const DEFAULT_FFT_SIZE = 2048
const OVERLAP_FACTOR = 4
const TWO_PI = Math.PI * 2
const HANN_COLA_GAIN = 2 / 3 // Exact unity normalization for 4x-overlapped Hann^2 window (sum = 1.5)

export const MIN_PITCH_SHIFT_SEMITONES = -6
export const MAX_PITCH_SHIFT_SEMITONES = 6

export function semitones_to_pitch_ratio(semitones: number): number {
    return Math.pow(2, semitones / 12)
}

export function clamp_pitch_shift_semitones(semitones: number): number {
    return Math.max(MIN_PITCH_SHIFT_SEMITONES, Math.min(MAX_PITCH_SHIFT_SEMITONES, Math.round(semitones)))
}

function wrap_phase(phase: number): number {
    let wrapped = phase % TWO_PI
    if (wrapped > Math.PI) wrapped -= TWO_PI
    else if (wrapped < -Math.PI) wrapped += TWO_PI
    return wrapped
}

/**
 * In-place iterative radix-2 Cooley-Tukey FFT with precomputed tables
 * for zero-allocation execution inside real-time AudioWorklet threads.
 */
class Radix2Fft {
    public readonly size: number
    private readonly bit_rev: Uint32Array
    private readonly cos_table: Float32Array
    private readonly sin_table: Float32Array

    constructor(size: number) {
        if ((size & (size - 1)) !== 0 || size < 16) {
            throw new Error(`FFT size must be a power of 2 >= 16, got ${size}`)
        }
        this.size = size
        const half = size >> 1
        this.bit_rev = new Uint32Array(size)
        this.cos_table = new Float32Array(half)
        this.sin_table = new Float32Array(half)

        const bits = Math.round(Math.log2(size))
        for (let i = 0; i < size; i++) {
            let rev = 0
            let n = i
            for (let b = 0; b < bits; b++) {
                rev = (rev << 1) | (n & 1)
                n >>= 1
            }
            this.bit_rev[i] = rev
        }

        for (let i = 0; i < half; i++) {
            const angle = (TWO_PI * i) / size
            this.cos_table[i] = Math.cos(angle)
            this.sin_table[i] = Math.sin(angle)
        }
    }

    public transform(re: Float32Array, im: Float32Array, inverse: boolean): void {
        const n = this.size
        const bit_rev = this.bit_rev
        const cos_table = this.cos_table
        const sin_table = this.sin_table

        for (let i = 0; i < n; i++) {
            const j = bit_rev[i]
            if (j > i) {
                const tmp_re = re[i]
                re[i] = re[j]
                re[j] = tmp_re

                const tmp_im = im[i]
                im[i] = im[j]
                im[j] = tmp_im
            }
        }

        const sin_sign = inverse ? 1 : -1

        for (let len = 2; len <= n; len <<= 1) {
            const half_len = len >> 1
            const table_step = n / len

            for (let start = 0; start < n; start += len) {
                for (let k = 0; k < half_len; k++) {
                    const twiddle_idx = k * table_step
                    const wr = cos_table[twiddle_idx]
                    const wi = sin_sign * sin_table[twiddle_idx]

                    const even_idx = start + k
                    const odd_idx = even_idx + half_len

                    const odd_re = re[odd_idx]
                    const odd_im = im[odd_idx]
                    const tr = wr * odd_re - wi * odd_im
                    const ti = wr * odd_im + wi * odd_re

                    re[odd_idx] = re[even_idx] - tr
                    im[odd_idx] = im[even_idx] - ti
                    re[even_idx] += tr
                    im[even_idx] += ti
                }
            }
        }

        if (inverse) {
            const inv_n = 1 / n
            for (let i = 0; i < n; i++) {
                re[i] *= inv_n
                im[i] *= inv_n
            }
        }
    }
}

/**
 * Single-channel tempo-preserving real-time pitch shifter using a
 * Laroche-Dolson peak-phase-locked STFT phase vocoder coupled with
 * a 4-point Catmull-Rom cubic resampler.
 */
export class PitchShifterChannel {
    private readonly fft_size: number
    private readonly half_bins: number
    private readonly synth_hop: number
    private readonly fft: Radix2Fft
    private readonly window: Float32Array
    private readonly bin_freq: Float32Array

    // Analysis & synthesis scratch buffers (zero runtime allocations)
    private readonly fft_re: Float32Array
    private readonly fft_im: Float32Array
    private readonly mag: Float32Array
    private readonly phase: Float32Array
    private readonly prev_ana_phase: Float32Array
    private readonly prev_syn_phase: Float32Array
    private readonly peak_indices: Int32Array
    private readonly peak_rotations: Float32Array

    // Circular input buffer
    private readonly in_mask: number
    private readonly in_buf: Float32Array
    private in_write = 0
    private in_read = 0
    private in_available = 0

    // Overlap-add synthesis accumulator
    private readonly ola_buf: Float32Array

    // Circular stretched buffer feeding the cubic resampler
    private readonly stretch_mask: number
    private readonly stretch_buf: Float32Array
    private stretch_write = 0
    private stretch_read_pos = 0
    private stretch_available = 0

    // Fractional hop error accumulator for drift-free 1:1 input/output rate
    private hop_error = 0
    private last_ana_hop = 0
    private has_prev_frame = false
    private is_primed = false
    private last_pitch_ratio = 1

    constructor(fft_size = DEFAULT_FFT_SIZE) {
        this.fft_size = fft_size
        this.half_bins = (fft_size >> 1) + 1
        this.synth_hop = fft_size / OVERLAP_FACTOR
        this.fft = new Radix2Fft(fft_size)

        this.window = new Float32Array(fft_size)
        for (let i = 0; i < fft_size; i++) {
            this.window[i] = 0.5 * (1 - Math.cos((TWO_PI * i) / fft_size))
        }

        this.bin_freq = new Float32Array(this.half_bins)
        for (let k = 0; k < this.half_bins; k++) {
            this.bin_freq[k] = (TWO_PI * k) / fft_size
        }

        this.fft_re = new Float32Array(fft_size)
        this.fft_im = new Float32Array(fft_size)
        this.mag = new Float32Array(this.half_bins)
        this.phase = new Float32Array(this.half_bins)
        this.prev_ana_phase = new Float32Array(this.half_bins)
        this.prev_syn_phase = new Float32Array(this.half_bins)
        this.peak_indices = new Int32Array(this.half_bins)
        this.peak_rotations = new Float32Array(this.half_bins)

        const in_cap = fft_size * 4
        this.in_mask = in_cap - 1
        this.in_buf = new Float32Array(in_cap)

        this.ola_buf = new Float32Array(fft_size)

        const stretch_cap = fft_size * 4
        this.stretch_mask = stretch_cap - 1
        this.stretch_buf = new Float32Array(stretch_cap)

        this.reset()
    }

    public reset(): void {
        this.in_buf.fill(0)
        this.ola_buf.fill(0)
        this.stretch_buf.fill(0)
        this.prev_ana_phase.fill(0)
        this.prev_syn_phase.fill(0)

        this.in_write = 0
        this.in_read = 0
        this.in_available = 0

        // Seed 2 guard samples so cubic interpolation always has lookbehind
        this.stretch_write = 2
        this.stretch_read_pos = 1
        this.stretch_available = 1

        this.hop_error = 0
        this.last_ana_hop = this.synth_hop
        this.has_prev_frame = false
        this.is_primed = false
    }

    public process_block(input: Float32Array, output: Float32Array, pitch_ratio: number): void {
        const block_len = output.length
        const clamped_ratio = Math.max(0.5, Math.min(2.0, pitch_ratio))

        if (Math.abs(clamped_ratio - this.last_pitch_ratio) > 0.001) {
            this.hop_error = 0
            this.last_pitch_ratio = clamped_ratio
        }

        // 1. Enqueue incoming audio block
        const in_buf = this.in_buf
        const in_mask = this.in_mask
        let in_write = this.in_write
        for (let i = 0; i < block_len; i++) {
            in_buf[in_write] = input[i]
            in_write = (in_write + 1) & in_mask
        }
        this.in_write = in_write
        this.in_available += block_len

        // 2. Run STFT frames whenever a full analysis window is ready
        const ideal_ana_hop = this.synth_hop / clamped_ratio
        while (this.in_available >= this.fft_size) {
            this.process_frame(this.last_ana_hop)

            const target_hop = ideal_ana_hop + this.hop_error
            const next_hop = Math.max(1, Math.min(this.fft_size - 1, Math.round(target_hop)))
            this.hop_error = target_hop - next_hop
            this.last_ana_hop = next_hop

            this.in_read = (this.in_read + next_hop) & in_mask
            this.in_available -= next_hop
        }

        // 3. Wait until one extra synthesis hop is buffered before starting playback
        // so the resampler never underflows between frames across any pitch ratio.
        if (!this.is_primed) {
            if (this.stretch_available < this.synth_hop * 2) {
                output.fill(0)
                return
            }
            this.is_primed = true
        }

        // 4. Keep stretched queue softly bounded after abrupt key changes
        const max_buffered = this.fft_size * 2
        if (this.stretch_available > max_buffered) {
            const drop = Math.floor(this.stretch_available - this.fft_size)
            this.stretch_read_pos = (this.stretch_read_pos + drop) & this.stretch_mask
            this.stretch_available -= drop
        }

        // 5. Resample stretched signal at pitch_ratio via 4-point Catmull-Rom interpolation
        const stretch_buf = this.stretch_buf
        const stretch_mask = this.stretch_mask
        for (let i = 0; i < block_len; i++) {
            if (this.stretch_available <= clamped_ratio + 2) {
                output[i] = 0
                continue
            }

            const pos = this.stretch_read_pos
            const idx = Math.floor(pos)
            const frac = pos - idx

            const y0 = stretch_buf[(idx - 1) & stretch_mask]
            const y1 = stretch_buf[idx & stretch_mask]
            const y2 = stretch_buf[(idx + 1) & stretch_mask]
            const y3 = stretch_buf[(idx + 2) & stretch_mask]

            const c0 = y1
            const c1 = 0.5 * (y2 - y0)
            const c2 = y0 - 2.5 * y1 + 2 * y2 - 0.5 * y3
            const c3 = 0.5 * (y3 - y0) + 1.5 * (y1 - y2)

            output[i] = ((c3 * frac + c2) * frac + c1) * frac + c0

            const next_pos = pos + clamped_ratio
            this.stretch_read_pos = next_pos >= stretch_mask + 1 ? next_pos - (stretch_mask + 1) : next_pos
            this.stretch_available -= clamped_ratio
        }
    }

    private process_frame(actual_ana_hop: number): void {
        const n = this.fft_size
        const half_bins = this.half_bins
        const synth_hop = this.synth_hop
        const re = this.fft_re
        const im = this.fft_im
        const win = this.window
        const in_buf = this.in_buf
        const in_mask = this.in_mask
        let read_idx = this.in_read

        for (let i = 0; i < n; i++) {
            re[i] = in_buf[read_idx] * win[i]
            im[i] = 0
            read_idx = (read_idx + 1) & in_mask
        }

        this.fft.transform(re, im, false)

        const mag = this.mag
        const phase = this.phase
        for (let k = 0; k < half_bins; k++) {
            const r = re[k]
            const j = im[k]
            mag[k] = Math.hypot(r, j)
            phase[k] = Math.atan2(j, r)
        }

        const prev_ana = this.prev_ana_phase
        const prev_syn = this.prev_syn_phase

        if (!this.has_prev_frame) {
            prev_ana.set(phase)
            prev_syn.set(phase)
            this.has_prev_frame = true
        } else {
            const bin_freq = this.bin_freq
            const peak_indices = this.peak_indices
            const peak_rotations = this.peak_rotations
            let peak_count = 0

            // Detect spectral peaks for Laroche-Dolson rigid identity phase locking
            for (let k = 1; k < half_bins - 1; k++) {
                const m = mag[k]
                if (m >= mag[k - 1] && m >= mag[k + 1]) {
                    const expected = bin_freq[k] * actual_ana_hop
                    const dev = wrap_phase(phase[k] - prev_ana[k] - expected)
                    const true_freq = bin_freq[k] + dev / actual_ana_hop
                    const next_syn = wrap_phase(prev_syn[k] + true_freq * synth_hop)

                    peak_indices[peak_count] = k
                    peak_rotations[peak_count] = next_syn - phase[k]
                    peak_count++
                }
            }

            if (peak_count === 0) {
                for (let k = 0; k < half_bins; k++) {
                    const expected = bin_freq[k] * actual_ana_hop
                    const dev = wrap_phase(phase[k] - prev_ana[k] - expected)
                    const true_freq = bin_freq[k] + dev / actual_ana_hop
                    const next_syn = wrap_phase(prev_syn[k] + true_freq * synth_hop)
                    prev_syn[k] = next_syn
                    re[k] = mag[k] * Math.cos(next_syn)
                    im[k] = mag[k] * Math.sin(next_syn)
                }
            } else {
                // Assign each bin to its nearest spectral peak and lock phase rotation
                let peak_ptr = 0
                for (let k = 0; k < half_bins; k++) {
                    while (
                        peak_ptr + 1 < peak_count &&
                        Math.abs(peak_indices[peak_ptr + 1] - k) < Math.abs(peak_indices[peak_ptr] - k)
                    ) {
                        peak_ptr++
                    }
                    const next_syn = wrap_phase(phase[k] + peak_rotations[peak_ptr])
                    prev_syn[k] = next_syn
                    re[k] = mag[k] * Math.cos(next_syn)
                    im[k] = mag[k] * Math.sin(next_syn)
                }
            }

            prev_ana.set(phase)
        }

        // Enforce Hermitian symmetry for real-valued IFFT output
        im[0] = 0
        im[half_bins - 1] = 0
        for (let k = 1; k < half_bins - 1; k++) {
            re[n - k] = re[k]
            im[n - k] = -im[k]
        }

        this.fft.transform(re, im, true)

        // Windowed overlap-add into accumulator
        const ola = this.ola_buf
        for (let i = 0; i < n; i++) {
            ola[i] += re[i] * win[i] * HANN_COLA_GAIN
        }

        // Emit completed synth_hop samples into stretched circular buffer
        const stretch_buf = this.stretch_buf
        const stretch_mask = this.stretch_mask
        let stretch_write = this.stretch_write
        for (let i = 0; i < synth_hop; i++) {
            stretch_buf[stretch_write] = ola[i]
            stretch_write = (stretch_write + 1) & stretch_mask
        }
        this.stretch_write = stretch_write
        this.stretch_available += synth_hop

        // Shift overlap-add buffer left by synth_hop
        ola.copyWithin(0, synth_hop)
        ola.fill(0, n - synth_hop)
    }
}
