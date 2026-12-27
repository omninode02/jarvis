/**
 * Lightweight, 100% local audio-signal processing for:
 * 1) Finger Snap detection (impulsive transient peak + rapid decay + high-band energy)
 * 2) Mouth Whistle detection (narrow-band tonal peak in 900-3600 Hz sustained over 180-350ms)
 *
 * Zero STT, zero cloud APIs, zero ML models, zero persisted audio.
 */

export type SoundTriggerKind = "snap" | "whistle";

export type TriggerDetection = {
  kind: SoundTriggerKind;
  confidence: number;
  frequencyHz?: number;
};

export type SnapMode = "double" | "single";

export type SnapFingerprint = {
  peakMin: number;
  highBandMin: number;
  zcrMin: number;
  calibratedAt: number;
};

export type SoundTriggerConfig = {
  snapEnabled: boolean;
  /** "double" (recommended, ~0 false triggers) or "single". */
  snapMode?: SnapMode;
  /** Optional personal snap calibration profile from Mic & Triggers Test. */
  snapProfile?: SnapFingerprint | null;
  whistleEnabled: boolean;
  /** Sensitivity from 0.2 (strict) to 0.95 (sensitive). Default 0.6. */
  sensitivity: number;
  /** Cooldown in ms after a trigger fires. Default 1600. */
  cooldownMs: number;
};

export function computeTimeStats(timeData: Float32Array): {
  rms: number;
  peak: number;
  zcr: number;
} {
  let sumSq = 0;
  let peak = 0;
  let crossings = 0;
  let prev = timeData[0] ?? 0;
  for (let i = 0; i < timeData.length; i++) {
    const sample = timeData[i] ?? 0;
    const v = Math.abs(sample);
    if (v > peak) peak = v;
    sumSq += v * v;
    if (i > 0 && ((prev >= 0 && sample < 0) || (prev < 0 && sample >= 0))) {
      crossings++;
    }
    prev = sample;
  }
  const rms = Math.sqrt(sumSq / Math.max(1, timeData.length));
  const zcr = crossings / Math.max(1, timeData.length - 1);
  return { rms, peak, zcr };
}

/**
 * Computes spectral features from byte FFT magnitudes (`0..255`).
 */
export function computeSpectralFeatures(
  freqData: Uint8Array,
  sampleRate: number,
  fftSize: number,
): {
  highBandRatio: number;
  whistlePeakHz: number;
  whistleTonalRatio: number;
} {
  const binHz = sampleRate / fftSize;
  let totalEnergy = 0;
  let highBandEnergy = 0;

  const minWhistleBin = Math.max(1, Math.floor(900 / binHz));
  const maxWhistleBin = Math.min(freqData.length - 1, Math.ceil(3600 / binHz));
  const minTotalBin = Math.max(1, Math.floor(150 / binHz));
  const maxTotalBin = Math.min(freqData.length - 1, Math.ceil(6500 / binHz));

  let bestBin = minWhistleBin;
  let bestVal = 0;

  for (let i = minTotalBin; i <= maxTotalBin; i++) {
    const mag = (freqData[i] ?? 0) / 255;
    const e = mag * mag;
    totalEnergy += e;
    const hz = i * binHz;
    if (hz >= 1200 && hz <= 6500) {
      highBandEnergy += e;
    }
    if (i >= minWhistleBin && i <= maxWhistleBin && mag > bestVal) {
      bestVal = mag;
      bestBin = i;
    }
  }

  let peakWindowEnergy = 0;
  const halfWindowBins = Math.max(1, Math.round(130 / binHz));
  for (
    let i = Math.max(minWhistleBin, bestBin - halfWindowBins);
    i <= Math.min(maxWhistleBin, bestBin + halfWindowBins);
    i++
  ) {
    const mag = (freqData[i] ?? 0) / 255;
    peakWindowEnergy += mag * mag;
  }

  const safeTotal = Math.max(1e-6, totalEnergy);
  return {
    highBandRatio: highBandEnergy / safeTotal,
    whistlePeakHz: bestBin * binHz,
    whistleTonalRatio: peakWindowEnergy / safeTotal,
  };
}

/**
 * Stateful dual-trigger evaluator combining independent Finger Snap & Mouth Whistle
 * detectors with adaptive noise floor tracking and per-trigger cooldowns.
 */
export class SoundTriggerEngine {
  private noiseFloor = 0.008;
  private lastSnapAt = 0;
  private lastWhistleAt = 0;

  // Pending snap transient awaiting fast-decay confirmation in the next frame
  private pendingSnap: { confidence: number; peak: number; at: number } | null = null;
  // First snap timestamp when running in "double" snap mode
  private firstSnapAt = 0;

  // Sustained tonal history for mouth whistle verification
  private whistleFrames: Array<{ hz: number; tonalRatio: number; rms: number }> = [];

  reset() {
    this.noiseFloor = 0.008;
    this.pendingSnap = null;
    this.firstSnapAt = 0;
    this.whistleFrames = [];
  }

  evaluateFrame(
    timeData: Float32Array,
    freqData: Uint8Array,
    sampleRate: number,
    fftSize: number,
    config: SoundTriggerConfig,
    now = Date.now(),
  ): TriggerDetection | null {
    const { rms, peak, zcr } = computeTimeStats(timeData);
    const { highBandRatio, whistlePeakHz, whistleTonalRatio } = computeSpectralFeatures(
      freqData,
      sampleRate,
      fftSize,
    );

    // Update adaptive noise floor only during quiet / non-burst frames
    if (rms < this.noiseFloor * 2.2) {
      this.noiseFloor = this.noiseFloor * 0.94 + Math.max(0.003, rms) * 0.06;
    }

    const sens = Math.min(0.95, Math.max(0.2, config.sensitivity));
    const cooldown = Math.max(600, config.cooldownMs);

    // 1) FINGER SNAP DETECTOR (percussive transient + high ZCR + high crest + high-band + fast decay)
    if (config.snapEnabled && now - this.lastSnapAt >= cooldown) {
      if (this.firstSnapAt && now - this.firstSnapAt > 950) {
        this.firstSnapAt = 0;
      }

      if (this.pendingSnap) {
        const elapsed = now - this.pendingSnap.at;
        // Confirm rapid decay within 110ms so speech, taps, and slight room noise are rejected
        if (elapsed <= 110 && peak < this.pendingSnap.peak * 0.45) {
          const conf = this.pendingSnap.confidence;
          this.pendingSnap = null;

          if ((config.snapMode ?? "double") === "double") {
            if (!this.firstSnapAt) {
              this.firstSnapAt = now;
              return null;
            }
            if (now - this.firstSnapAt >= 150 && now - this.firstSnapAt <= 950) {
              this.firstSnapAt = 0;
              this.lastSnapAt = now;
              return { kind: "snap", confidence: conf };
            }
            this.firstSnapAt = now;
            return null;
          }

          this.lastSnapAt = now;
          return { kind: "snap", confidence: conf };
        }
        if (elapsed > 110) {
          this.pendingSnap = null;
        }
      }

      const profile = config.snapProfile;
      const minPeak = profile ? profile.peakMin : 0.38 - sens * 0.18;
      const minSpike = 8.5 - sens * 3.0; // 6.7x above adaptive noise floor at 0.6 sens
      const minHighBand = profile ? profile.highBandMin : 0.52;
      const minZcr = profile ? profile.zcrMin : 0.12;
      const crest = peak / Math.max(0.002, rms);
      const spike = peak / Math.max(0.004, this.noiseFloor);

      if (
        peak >= minPeak &&
        spike >= minSpike &&
        crest >= 3.6 &&
        highBandRatio >= minHighBand &&
        zcr >= minZcr
      ) {
        const conf = Math.min(
          1,
          0.35 * Math.min(1, crest / 7) +
            0.35 * Math.min(1, highBandRatio / 0.8) +
            0.3 * Math.min(1, spike / 14),
        );
        if (conf >= 0.68 - (sens - 0.5) * 0.18) {
          this.pendingSnap = { confidence: conf, peak, at: now };
        }
      }
    } else {
      this.pendingSnap = null;
    }

    // 2) MOUTH WHISTLE DETECTOR (stable narrow-band tonal frequency in 900-3600 Hz)
    if (config.whistleEnabled && now - this.lastWhistleAt >= cooldown) {
      const minRms = 0.045 - sens * 0.02;
      const minTonalRatio = 0.64 - sens * 0.16; // e.g. 0.544 at 0.6 sensitivity
      if (rms >= minRms && whistleTonalRatio >= minTonalRatio) {
        this.whistleFrames.push({ hz: whistlePeakHz, tonalRatio: whistleTonalRatio, rms });
        if (this.whistleFrames.length > 7) this.whistleFrames.shift();

        if (this.whistleFrames.length >= 5) {
          const avgHz =
            this.whistleFrames.reduce((acc, f) => acc + f.hz, 0) / this.whistleFrames.length;
          const consistent = this.whistleFrames.every(
            (f) => Math.abs(f.hz - avgHz) <= avgHz * 0.1,
          );
          if (consistent) {
            const avgTonal =
              this.whistleFrames.reduce((acc, f) => acc + f.tonalRatio, 0) /
              this.whistleFrames.length;
            const confidence = Math.min(1, avgTonal * 1.35);
            this.whistleFrames = [];
            this.lastWhistleAt = now;
            return {
              kind: "whistle",
              confidence,
              frequencyHz: Math.round(avgHz),
            };
          }
        }
      } else {
        if (this.whistleFrames.length > 0) this.whistleFrames.shift();
      }
    } else {
      this.whistleFrames = [];
    }

    return null;
  }
}
