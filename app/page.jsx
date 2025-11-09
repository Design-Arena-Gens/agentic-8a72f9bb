"use client";

import { useEffect, useMemo, useRef, useState } from "react";

const DRUM_TRACKS = [
  { id: "kick", label: "کیک", color: "#ff6b6b" },
  { id: "snare", label: "اسنیر", color: "#ffd93d" },
  { id: "hat", label: "های‌هت", color: "#6bcfff" }
];

const NOTE_SET = ["A2", "C3", "E3", "G3", "A3", "C4", "D4", "E4"];
const PAD_CHORDS = [
  { name: "Am", notes: ["A3", "C4", "E4"] },
  { name: "F", notes: ["F3", "A3", "C4"] },
  { name: "G", notes: ["G3", "B3", "D4"] },
  { name: "Dm", notes: ["D3", "F3", "A3"] }
];
const DEFAULT_STEPS = 16;

const noteFrequency = (() => {
  const base = { A: 440 };
  const cache = {};
  const getSemitone = (note) => {
    const map = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };
    const pitch = note.slice(0, -1);
    const octave = parseInt(note.slice(-1), 10);
    const semitone = map[pitch] + (octave - 4) * 12;
    return semitone;
  };
  return (note) => {
    if (cache[note]) return cache[note];
    const semi = getSemitone(note);
    const freq = base.A * Math.pow(2, semi / 12);
    cache[note] = freq;
    return freq;
  };
})();

function createImpulseResponse(ctx, duration = 2, decay = 2) {
  const rate = ctx.sampleRate;
  const length = rate * duration;
  const impulse = ctx.createBuffer(2, length, rate);
  for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
    const impulseData = impulse.getChannelData(channel);
    for (let i = 0; i < length; i += 1) {
      impulseData[i] =
        (Math.random() * 2 - 1) * Math.pow(1 - i / length, decay);
    }
  }
  return impulse;
}

export default function Page() {
  const [tempo, setTempo] = useState(132);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState(-1);
  const [filterCutoff, setFilterCutoff] = useState(3200);
  const [reverbLevel, setReverbLevel] = useState(0.25);
  const [padEnabled, setPadEnabled] = useState(true);
  const [selectedPadChord, setSelectedPadChord] = useState(PAD_CHORDS[0].name);
  const [arpeggiatorEnabled, setArpeggiatorEnabled] = useState(true);

  const [drumPatterns, setDrumPatterns] = useState(() =>
    DRUM_TRACKS.reduce((acc, track, index) => {
      const preset = new Array(DEFAULT_STEPS).fill(false);
      if (track.id === "kick") {
        preset[0] = preset[8] = true;
      }
      if (track.id === "snare") {
        preset[4] = preset[12] = true;
      }
      if (track.id === "hat") {
        for (let i = 0; i < DEFAULT_STEPS; i += 2) {
          preset[i] = true;
        }
      }
      acc[track.id] = preset;
      return acc;
    }, {})
  );

  const [bassPattern, setBassPattern] = useState(() => {
    const base = new Array(DEFAULT_STEPS).fill(null);
    base[0] = "A2";
    base[4] = "E3";
    base[8] = "G3";
    base[12] = "E3";
    return base;
  });

  const schedulerRef = useRef(null);
  const audioCtxRef = useRef(null);
  const masterGainRef = useRef(null);
  const filterRef = useRef(null);
  const convolverRef = useRef(null);
  const arpCounterRef = useRef(0);

  const stepDuration = useMemo(
    () => (60 / tempo) / 4,
    [tempo]
  );

  const ensureAudioContext = () => {
    if (typeof window === "undefined") return null;
    if (audioCtxRef.current) return audioCtxRef.current;
    const context = new (window.AudioContext || window.webkitAudioContext)();
    const master = context.createGain();
    master.gain.value = 0.7;

    const filter = context.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = filterCutoff;
    filter.Q.value = 0.7;

    const convolver = context.createConvolver();
    convolver.buffer = createImpulseResponse(context, 3.2, 2.8);

    filter.connect(master);
    const reverbMix = context.createGain();
    reverbMix.gain.value = 1;
    convolver.connect(reverbMix);
    reverbMix.connect(master);
    master.connect(context.destination);

    audioCtxRef.current = context;
    masterGainRef.current = master;
    filterRef.current = filter;
    convolverRef.current = convolver;

    return context;
  };

  const connectNode = (node) => {
    if (!audioCtxRef.current) return;
    node.connect(filterRef.current);
    const wet = audioCtxRef.current.createGain();
    wet.gain.value = reverbLevel;
    node.connect(wet);
    wet.connect(convolverRef.current);
  };

  const playKick = (time) => {
    const ctx = audioCtxRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(120, time);
    osc.frequency.exponentialRampToValueAtTime(45, time + 0.18);
    gain.gain.setValueAtTime(1, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.2);
    osc.connect(gain);
    connectNode(gain);
    osc.start(time);
    osc.stop(time + 0.25);
  };

  const playSnare = (time) => {
    const ctx = audioCtxRef.current;
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.3, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < output.length; i += 1) {
      output[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = "highpass";
    noiseFilter.frequency.setValueAtTime(1800, time);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(1, time);
    gain.gain.exponentialRampToValueAtTime(0.01, time + 0.2);
    noise.connect(noiseFilter);
    noiseFilter.connect(gain);
    connectNode(gain);
    noise.start(time);
    noise.stop(time + 0.21);
  };

  const playHat = (time) => {
    const ctx = audioCtxRef.current;
    const noiseBuffer = ctx.createBuffer(1, ctx.sampleRate * 0.05, ctx.sampleRate);
    const output = noiseBuffer.getChannelData(0);
    for (let i = 0; i < output.length; i += 1) {
      output[i] = Math.random() * 2 - 1;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = noiseBuffer;
    const filter = ctx.createBiquadFilter();
    filter.type = "highpass";
    filter.frequency.value = 5000;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.6, time);
    gain.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
    noise.connect(filter);
    filter.connect(gain);
    connectNode(gain);
    noise.start(time);
    noise.stop(time + 0.1);
  };

  const playBass = (note, time) => {
    const ctx = audioCtxRef.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(noteFrequency(note), time);
    gain.gain.setValueAtTime(0.0001, time);
    gain.gain.linearRampToValueAtTime(0.35, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.38);
    osc.connect(gain);
    connectNode(gain);
    osc.start(time);
    osc.stop(time + 0.4);
  };

  const playPadChord = (time) => {
    if (!padEnabled) return;
    const ctx = audioCtxRef.current;
    const chord = PAD_CHORDS.find((c) => c.name === selectedPadChord) ?? PAD_CHORDS[0];
    chord.notes.forEach((note, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = index === 0 ? "sawtooth" : "triangle";
      osc.frequency.setValueAtTime(noteFrequency(note) / (index === 0 ? 1 : 2), time);
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(0.22, time + 0.4);
      gain.gain.linearRampToValueAtTime(0.15, time + 1.2);
      gain.gain.linearRampToValueAtTime(0.001, time + 2.5);
      osc.connect(gain);
      connectNode(gain);
      osc.start(time);
      osc.stop(time + 2.6);
    });
  };

  const playArpeggio = (time) => {
    if (!arpeggiatorEnabled) return;
    const ctx = audioCtxRef.current;
    const index = arpCounterRef.current % NOTE_SET.length;
    const note = NOTE_SET[index];
    arpCounterRef.current += 1;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "square";
    osc.frequency.setValueAtTime(noteFrequency(note) * 2, time);
    gain.gain.setValueAtTime(0.001, time);
    gain.gain.linearRampToValueAtTime(0.12, time + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + 0.18);
    osc.connect(gain);
    connectNode(gain);
    osc.start(time);
    osc.stop(time + 0.2);
  };

  const handleStep = (stepIndex) => {
    if (!audioCtxRef.current) return;
    const ctx = audioCtxRef.current;
    const scheduleTime = ctx.currentTime + 0.05;
    if (drumPatterns.kick[stepIndex]) playKick(scheduleTime);
    if (drumPatterns.snare[stepIndex]) playSnare(scheduleTime);
    if (drumPatterns.hat[stepIndex]) playHat(scheduleTime);

    const bassNote = bassPattern[stepIndex];
    if (bassNote) playBass(bassNote, scheduleTime);

    if (stepIndex % 8 === 0) {
      playPadChord(scheduleTime);
    }
    if (stepIndex % 2 === 0) {
      playArpeggio(scheduleTime);
    }
  };

  useEffect(() => {
    if (!filterRef.current) return;
    filterRef.current.frequency.cancelScheduledValues(0);
    filterRef.current.frequency.setTargetAtTime(
      filterCutoff,
      audioCtxRef.current?.currentTime ?? 0,
      0.08
    );
  }, [filterCutoff]);

  useEffect(() => {
    if (!isPlaying) {
      if (schedulerRef.current) {
        clearInterval(schedulerRef.current);
        schedulerRef.current = null;
      }
      return;
    }
    const context = ensureAudioContext();
    context?.resume();
    setCurrentStep((prev) => {
      const firstStep = (prev + 1) % DEFAULT_STEPS;
      handleStep(firstStep);
      return firstStep;
    });
    const interval = setInterval(() => {
      setCurrentStep((prev) => {
        const nextStep = (prev + 1) % DEFAULT_STEPS;
        handleStep(nextStep);
        return nextStep;
      });
    }, stepDuration * 1000);
    schedulerRef.current = interval;
    return () => {
      clearInterval(interval);
    };
  }, [
    isPlaying,
    stepDuration,
    drumPatterns,
    bassPattern,
    padEnabled,
    selectedPadChord,
    arpeggiatorEnabled,
    reverbLevel
  ]);

  useEffect(() => {
    return () => {
      if (schedulerRef.current) clearInterval(schedulerRef.current);
      if (audioCtxRef.current) audioCtxRef.current.close();
    };
  }, []);

  const toggleDrumStep = (trackId, index) => {
    setDrumPatterns((prev) => ({
      ...prev,
      [trackId]: prev[trackId].map((value, idx) =>
        idx === index ? !value : value
      )
    }));
  };

  const cycleBassNote = (idx) => {
    setBassPattern((prev) => {
      const current = prev[idx];
      if (current === null) return prev.map((value, index) => (index === idx ? NOTE_SET[0] : value));
      const currentIndex = NOTE_SET.indexOf(current);
      const nextIndex = (currentIndex + 1) % (NOTE_SET.length + 1);
      const nextValue = NOTE_SET[nextIndex] ?? null;
      return prev.map((value, index) => (index === idx ? nextValue : value));
    });
  };

  const resetPatterns = () => {
    setDrumPatterns(DRUM_TRACKS.reduce((acc, track, index) => {
      const base = new Array(DEFAULT_STEPS).fill(false);
      if (track.id === "kick") {
        base[0] = base[8] = true;
      }
      if (track.id === "snare") {
        base[4] = base[12] = true;
      }
      if (track.id === "hat") {
        for (let i = 0; i < DEFAULT_STEPS; i += 2) base[i] = true;
      }
      acc[track.id] = base;
      return acc;
    }, {}));
    setBassPattern(() => {
      const base = new Array(DEFAULT_STEPS).fill(null);
      base[0] = "A2";
      base[4] = "E3";
      base[8] = "G3";
      base[12] = "E3";
      return base;
    });
    arpCounterRef.current = 0;
  };

  return (
    <main className="wrapper">
      <header className="hero">
        <div>
          <h1>ماشین ساخت موزیک ترنس</h1>
          <p>
            الگوهای درام، باس، آکورد و آرپژ را ترکیب کنید، فیلتر و ریورب را
            تنظیم کنید و یک گام ترنس تازه بسازید.
          </p>
        </div>
        <div className="transport">
          <button
            className={`transport-btn ${isPlaying ? "stop" : "play"}`}
            type="button"
            onClick={() => {
              ensureAudioContext()?.resume();
              setIsPlaying((prev) => !prev);
            }}
          >
            {isPlaying ? "توقف" : "پخش"}
          </button>
          <div className="tempo-control">
            <span>تمپو</span>
            <input
              type="range"
              min="118"
              max="142"
              value={tempo}
              onChange={(event) => setTempo(Number(event.target.value))}
            />
            <strong>{tempo} BPM</strong>
          </div>
        </div>
      </header>

      <section className="grid">
        {DRUM_TRACKS.map((track) => (
          <article key={track.id} className="module">
            <div className="module-heading">
              <span className="swatch" style={{ backgroundColor: track.color }} />
              <h2>{track.label}</h2>
            </div>
            <div className="steps">
              {drumPatterns[track.id].map((active, index) => (
                <button
                  key={index}
                  type="button"
                  className={`step ${active ? "active" : ""} ${
                    currentStep === index ? "current" : ""
                  }`}
                  onClick={() => toggleDrumStep(track.id, index)}
                >
                  {index + 1}
                </button>
              ))}
            </div>
          </article>
        ))}

        <article className="module">
          <div className="module-heading">
            <span className="swatch" style={{ backgroundColor: "#9d6bff" }} />
            <h2>الگوی باس</h2>
          </div>
          <div className="steps">
            {bassPattern.map((value, index) => (
              <button
                key={index}
                type="button"
                className={`step bass ${value ? "active" : ""} ${
                  currentStep === index ? "current" : ""
                }`}
                onClick={() => cycleBassNote(index)}
              >
                {value ?? "—"}
              </button>
            ))}
          </div>
        </article>

        <article className="module fx">
          <div className="module-heading">
            <span className="swatch" style={{ backgroundColor: "#36d7b7" }} />
            <h2>افکت و پد</h2>
          </div>
          <div className="control-group">
            <label htmlFor="filter">فیلتر پایین‌گذر</label>
            <input
              id="filter"
              type="range"
              min="400"
              max="8000"
              value={filterCutoff}
              onChange={(event) => setFilterCutoff(Number(event.target.value))}
            />
            <span>{filterCutoff.toFixed(0)} Hz</span>
          </div>
          <div className="control-group">
            <label htmlFor="reverb">ریورب</label>
            <input
              id="reverb"
              type="range"
              min="0"
              max="0.8"
              step="0.05"
              value={reverbLevel}
              onChange={(event) => setReverbLevel(Number(event.target.value))}
            />
            <span>{Math.round(reverbLevel * 100)}%</span>
          </div>
          <div className="toggle-row">
            <label className="toggle">
              <input
                type="checkbox"
                checked={padEnabled}
                onChange={(event) => setPadEnabled(event.target.checked)}
              />
              <span>پد هارمونیک</span>
            </label>
            <label className="toggle">
              <input
                type="checkbox"
                checked={arpeggiatorEnabled}
                onChange={(event) => setArpeggiatorEnabled(event.target.checked)}
              />
              <span>آرپژ سریع</span>
            </label>
          </div>
          <div className="select-row">
            <label htmlFor="chord">آکورد پد</label>
            <select
              id="chord"
              value={selectedPadChord}
              onChange={(event) => setSelectedPadChord(event.target.value)}
            >
              {PAD_CHORDS.map((chord) => (
                <option key={chord.name} value={chord.name}>
                  {chord.name}
                </option>
              ))}
            </select>
          </div>
          <button className="secondary" type="button" onClick={resetPatterns}>
            بازنشانی پترن‌ها
          </button>
        </article>
      </section>

      <footer className="footer">
        <p>برای ضبط، از ابزار ضبط سیستم استفاده کنید و قطعات را ذخیره کنید.</p>
      </footer>
    </main>
  );
}
