export function createPlugin(Tone) {
  // 1. Create the Tone.js PolySynth
  const synth = new Tone.PolySynth(Tone.Synth, {
    oscillator: { type: "fatsawtooth", count: 3, spread: 30 },
    envelope: { attack: 0.05, decay: 0.2, sustain: 0.6, release: 0.8 }
  });

  // 2. Return standard interface so the DAW can wire it up and draw knobs
  return {
    name: "SuperSaw Poly",
    type: "instrument",
    node: synth,
    params: [
      { name: "Detune", min: -50, max: 50, value: 0, onChange: (v) => synth.set({ detune: v }) },
      { name: "Attack", min: 0.01, max: 1.0, value: 0.05, onChange: (v) => synth.set({ envelope: { attack: v } }) },
      { name: "Release", min: 0.1, max: 3.0, value: 0.8, onChange: (v) => synth.set({ envelope: { release: v } }) }
    ]
  };
}
