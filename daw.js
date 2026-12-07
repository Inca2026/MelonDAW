const tracks = [];
let selectedTrackIndex = 0;
const scale = ["C4", "D4", "E4", "G4", "A4", "C5", "D5", "E5"];

// 1. Default Built-in Synth Factory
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

// 2. Load Built-In Plugins from /plugins/manifest.json
async function loadBuiltInFolder() {
  const listEl = document.getElementById('builtinList');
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
    console.error("Manifest error:", e);
    listEl.innerHTML = `<p class="hint">Could not read <code>/plugins/manifest.json</code> (${e.message}). Check JSON syntax.</p>`;
  }
}

function addPluginToSidebar(name, moduleUrl) {
  const div = document.createElement('div');
  div.className = 'plugin-item';
  
  const span = document.createElement('span');
  span.textContent = name;
  
  const btn = document.createElement('button');
  btn.textContent = 'Load';
  btn.onclick = () => loadPluginIntoTrack(moduleUrl);

  div.append(span, btn);
  document.getElementById('builtinList').appendChild(div);
}

// 3. Dynamically Import Plugin (Built-in Folder OR User Upload)
async function loadPluginIntoTrack(url) {
  const track = tracks[selectedTrackIndex];
  if (!track) return alert("Add a track first!");
  
  try {
    await Tone.start();
    const module = await import(url);
    const plugin = module.createPlugin(Tone);

    if (plugin.type === "instrument") {
      track.instrument.node.dispose();
      track.instrument = plugin;
      reconnectTrackChain(track);
    } else if (plugin.type === "effect") {
      track.effects.push(plugin);
      reconnectTrackChain(track);
    }
    renderTracks();
    renderInspector(track);
  } catch (err) {
    console.error("Plugin load error:", err);
    alert(`Failed to load plugin: ${err.message}`);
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

// User File Upload Handler
document.getElementById('pluginUpload').onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const blobUrl = URL.createObjectURL(file);
  addPluginToSidebar(file.name.replace('.js', ''), blobUrl);
  loadPluginIntoTrack(blobUrl);
};

// 4. Track & UI Management
function addTrack() {
  const index = tracks.length;
  const channel = new Tone.Channel(0, 0).toDestination();
  const instrument = createDefaultSynth();
  instrument.node.connect(channel);

  const track = {
    name: `Track ${index + 1}`,
    channel,
    instrument,
    effects: [],
    steps: Array(16).fill(false)
  };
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
  container.innerHTML = '';
  tracks.forEach((track, tIdx) => {
    const row = document.createElement('div');
    row.className = `track ${tIdx === selectedTrackIndex ? 'selected' : ''}`;
    row.onclick = () => selectTrack(tIdx);

    const header = document.createElement('div');
    header.className = 'track-header';
    header.innerHTML = `<strong>${track.name}</strong><span class="subtext">${track.instrument.name}</span>`;
    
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

// 5. Transport & Sequencer Loop
let step = 0;
Tone.Transport.scheduleRepeat((time) => {
  document.querySelectorAll('.cell').forEach(c => c.classList.toggle('playhead', parseInt(c.dataset.step) === step));
  tracks.forEach((track, tIdx) => {
    if (track.steps[step]) {
      const note = scale[(step + tIdx * 2) % scale.length];
      track.instrument.node.triggerAttackRelease(note, "16n", time);
    }
  });
  step = (step + 1) % 16;
}, "16n");

document.getElementById('playBtn').onclick = async () => {
  await Tone.start();
  Tone.Transport.start();
};

document.getElementById('stopBtn').onclick = () => {
  Tone.Transport.stop();
  step = 0;
};

document.getElementById('bpmInput').onchange = (e) => {
  Tone.Transport.bpm.value = e.target.value;
};

document.getElementById('addTrackBtn').onclick = addTrack;

// 6. Export Audio to WAV (Initialized safely on click)
document.getElementById('exportBtn').onclick = async () => {
  await Tone.start();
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
};

// Initialize DAW
addTrack();
loadBuiltInFolder();
