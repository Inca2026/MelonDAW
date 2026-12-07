const tracks = [];
let selectedTrackIndex = 0;
let audioInitialized = false;
let step = 0;
const scale = ["C4", "D4", "E4", "G4", "A4", "C5", "D5", "E5"];

// 1. Unlock Chrome Audio & Build Real Tone.js Nodes on First Click
async function ensureAudioStarted() {
  if (audioInitialized) return;
  await Tone.start();
  audioInitialized = true;

  // Build real Tone.js synths/channels for any tracks already on screen
  for (const track of tracks) {
    if (!track.channel) {
      track.channel = new Tone.Channel(0, 0).toDestination();
    }
    if (!track.instrument) {
      if (track.pendingPluginUrl) {
        const mod = await import(track.pendingPluginUrl);
        track.instrument = mod.createPlugin(Tone);
      } else {
        track.instrument = createDefaultSynth();
      }
      track.instrument.node.connect(track.channel);
    }
  }

  // Start the sequencer clock
  Tone.Transport.scheduleRepeat((time) => {
    document.querySelectorAll('.cell').forEach(c => {
      c.classList.toggle('playhead', parseInt(c.dataset.step) === step);
    });
    tracks.forEach((track, tIdx) => {
      if (track.steps[step] && track.instrument) {
        const note = scale[(step + tIdx * 2) % scale.length];
        track.instrument.node.triggerAttackRelease(note, "16n", time);
      }
    });
    step = (step + 1) % 16;
  }, "16n");

  renderInspector(tracks[selectedTrackIndex]);
}

// 2. Default Built-in Synth (Stores knob values safely even before audio unlocks)
function createDefaultSynth() {
  const synth = new Tone.PolySynth(Tone.Synth);
  return {
    name: "Default PolySynth",
    type: "instrument",
    node: synth,
    params: [
      { name: "Attack", min: 0.01, max: 1, value: 0.02, onChange: v => synth.set({ envelope: { attack: v } }) },
      { name: "Decay", min: 0.05, max: 1, value: 0.2, onChange: v => synth.set({ envelope: { decay: v } }) },
      { name: "Release", min: 0.1, max: 2, value: 0.5, onChange: v => synth.set({ envelope: { release: v } }) }
    ]
  };
}

// 3. Load Built-In Plugins from /plugins/manifest.json
async function loadBuiltInFolder() {
  const listEl = document.getElementById('builtinList');
  if (!listEl) return;
  try {
    const res = await fetch('./plugins/manifest.json');
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const manifest = await res.json();

    const allItems = [...(manifest.instruments || []), ...(manifest.effects || [])];
    if (allItems.length === 0) {
      listEl.innerHTML = `<p class="hint">No plugins listed in manifest.json yet.</p>`;
      return;
    }
    allItems.forEach(item => addPluginToSidebar(item.name, item.path));
  } catch (e) {
    listEl.innerHTML = `<p class="hint">Could not load <code>/plugins/manifest.json</code> (${e.message}).</p>`;
  }
}

function addPluginToSidebar(name, moduleUrl) {
  const div = document.createElement('div');
  div.className = 'plugin-item';

  const span = document.createElement('span');
  span.textContent = name;

  const btn = document.createElement('button');
  btn.textContent = 'Load';
  btn.onclick = () => loadPluginIntoTrack(moduleUrl, name);

  div.append(span, btn);
  document.getElementById('builtinList').appendChild(div);
}

// 4. Load Plugin into Selected Track
async function loadPluginIntoTrack(url, fallbackName = "Custom Plugin") {
  const track = tracks[selectedTrackIndex];
  if (!track) return alert("Add a track first!");

  try {
    await ensureAudioStarted();
    const module = await import(url);
    const plugin = module.createPlugin(Tone);

    if (plugin.type === "instrument") {
      if (track.instrument?.node) track.instrument.node.dispose();
      track.instrument = plugin;
      track.displayName = plugin.name || fallbackName;
      reconnectTrackChain(track);
    } else if (plugin.type === "effect") {
      track.effects.push(plugin);
      reconnectTrackChain(track);
    }
    renderTracks();
    renderInspector(track);
  } catch (err) {
    console.error("Plugin load error:", err);
    alert(`Plugin error: ${err.message}`);
  }
}

function reconnectTrackChain(track) {
  track.instrument.node.disconnect();
  let current = track.instrument.node;
  track.effects.forEach(fx => {
    fx.node.disconnect();
    current.connect(fx.node);
    current = fx.node;
  });
  current.connect(track.channel);
}

// 5. Track & UI Rendering (Works immediately on load without Chrome blocking it)
function addTrack() {
  const index = tracks.length;
  const track = {
    name: `Track ${index + 1}`,
    displayName: "Default PolySynth",
    channel: audioInitialized ? new Tone.Channel(0, 0).toDestination() : null,
    instrument: audioInitialized ? createDefaultSynth() : null,
    effects: [],
    steps: Array(16).fill(false)
  };
  if (track.instrument && track.channel) {
    track.instrument.node.connect(track.channel);
  }
  tracks.push(track);
  renderTracks();
  selectTrack(index);
}

function selectTrack(index) {
  selectedTrackIndex = index;
  renderTracks();
  renderInspector(tracks[index]);
}

function renderTracks() {
  const container = document.getElementById('tracksContainer');
  if (!container) return;
  container.innerHTML = '';

  tracks.forEach((track, tIdx) => {
    const row = document.createElement('div');
    row.className = `track ${tIdx === selectedTrackIndex ? 'selected' : ''}`;
    row.onclick = () => selectTrack(tIdx);

    const header = document.createElement('div');
    header.className = 'track-header';
    header.innerHTML = `<strong>${track.name}</strong><span class="subtext">${track.displayName}</span>`;

    const grid = document.createElement('div');
    grid.className = 'track-grid';
    track.steps.forEach((active, sIdx) => {
      const cell = document.createElement('div');
      cell.className = `cell ${active ? 'active' : ''}`;
      cell.dataset.step = sIdx;
      cell.onclick = (e) => {
        e.stopPropagation();
        track.steps[sIdx] = !track.steps[sIdx];
        cell.classList.toggle('active');
      };
      grid.appendChild(cell);
    });

    row.append(header, grid);
    container.appendChild(row);
  });
}

function renderInspector(track) {
  const insp = document.getElementById('inspector');
  if (!insp || !track) return;

  if (!track.instrument) {
    insp.innerHTML = `<div><h4>${track.name}: ${track.displayName}</h4><p class="subtext">Click <strong>Play</strong> or <strong>Load</strong> on a plugin to activate synth controls.</p></div>`;
    return;
  }

  insp.innerHTML = `
    <div>
      <h4>${track.name}: ${track.instrument.name}</h4>
      <p class="subtext">FX Chain: ${track.effects.map(e => e.name).join(' → ') || 'None'}</p>
    </div>
  `;

  const allParams = [...track.instrument.params, ...track.effects.flatMap(fx => fx.params)];
  allParams.forEach(p => {
    const group = document.createElement('div');
    group.className = 'knob-group';
    group.innerHTML = `<label>${p.name}</label><input type="range" min="${p.min}" max="${p.max}" step="0.01" value="${p.value}">`;
    group.querySelector('input').oninput = (e) => p.onChange(parseFloat(e.target.value));
    insp.appendChild(group);
  });
}

// 6. Wire Up Buttons Safely
document.getElementById('playBtn')?.addEventListener('click', async () => {
  await ensureAudioStarted();
  Tone.Transport.start();
});

document.getElementById('stopBtn')?.addEventListener('click', () => {
  Tone.Transport.stop();
  step = 0;
});

document.getElementById('bpmInput')?.addEventListener('change', (e) => {
  Tone.Transport.bpm.value = e.target.value;
});

document.getElementById('addTrackBtn')?.addEventListener('click', addTrack);

document.getElementById('pluginUpload')?.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const blobUrl = URL.createObjectURL(file);
  const cleanName = file.name.replace('.js', '');
  addPluginToSidebar(cleanName, blobUrl);
  loadPluginIntoTrack(blobUrl, cleanName);
});

document.getElementById('exportBtn')?.addEventListener('click', async () => {
  await ensureAudioStarted();
  const recorder = new Tone.Recorder();
  Tone.Destination.connect(recorder);
  recorder.start();
  Tone.Transport.start();
  alert("Recording 4 seconds of your loop...");
  setTimeout(async () => {
    Tone.Transport.stop();
    const recording = await recorder.stop();
    const url = URL.createObjectURL(recording);
    const a = document.createElement("a");
    a.download = "melondaw-mix.wav";
    a.href = url;
    a.click();
  }, 4000);
});

// Initialize UI immediately
addTrack();
loadBuiltInFolder();

// Dynamically load Tone.js from split URL parts
const toneUrl = [
  "https://",
  "https://cloudflare.com",
  "/ajax/libs/tone/14.8.49/",
  "Tone.js"
].join("");

await new Promise((resolve, reject) => {
  const s = document.createElement("script");
  s.src = toneUrl;
  s.onload = resolve;
  s.onerror = reject;
  document.head.appendChild(s);
});

