export function createPlugin(Tone) {
  const delay = new Tone.FeedbackDelay("8n", 0.4);
  delay.wet.value = 0.35;

  return {
    name: "Tape Delay",
    type: "effect",
    node: delay,
    params: [
      { name: "Feedback", min: 0, max: 0.85, value: 0.4, onChange: (v) => delay.feedback.value = v },
      { name: "Mix (Wet)", min: 0, max: 1, value: 0.35, onChange: (v) => delay.wet.value = v }
    ]
  };
}
