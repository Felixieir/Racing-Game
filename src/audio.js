// Procedural stereo mix. No samples to download and no context before the first gesture.
export function createAudio() {
  let context,
    mix,
    closed = false
  return {
    unlock(settings) {
      const Context = globalThis.AudioContext || globalThis.webkitAudioContext
      if (closed || !Context) return
      if (!context) {
        try {
          context = new Context()
          mix = createMixer(context)
        } catch {
          context?.close().catch(() => {})
          closed = true
          return
        }
      }
      mix.volume(settings)
      // Safari can report "interrupted" after switching apps.
      if (context.state !== 'running') context.resume().catch(() => {})
    },
    update(state, settings) {
      if (context?.state === 'running') mix.update(state, settings)
    },
    suspend() {
      context?.suspend().catch(() => {})
    },
    dispose() {
      closed = true
      context?.close().catch(() => {})
      context = mix = null
    },
  }
}

function createMixer(ctx) {
  function gain(out, value = 0) {
    const node = ctx.createGain()
    node.gain.value = value
    node.connect(out)
    return node
  }
  function filter(out, type, frequency, q) {
    const node = ctx.createBiquadFilter()
    node.type = type
    node.frequency.value = frequency
    node.Q.value = q
    node.connect(out)
    return node
  }
  const targets = new WeakMap()
  function glide(param, value, tau = 0.04) {
    if (targets.get(param) === value) return
    targets.set(param, value)
    param.setTargetAtTime(value, ctx.currentTime, tau)
  }

  const compressor = ctx.createDynamicsCompressor()
  compressor.threshold.value = -15
  compressor.knee.value = 12
  compressor.ratio.value = 4
  compressor.connect(ctx.destination)
  const master = gain(compressor)
  const effects = gain(master)
  const music = gain(master)
  const score = filter(music, 'lowpass', 2400, 0.6)
  function volume(settings) {
    glide(master.gain, settings.volume)
  }

  // Reuse a single buffer for wind, tyre hiss, impacts and electronic percussion.
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
  const data = noise.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  function voice(out, type, hz) {
    const source = type === 'noise' ? ctx.createBufferSource() : ctx.createOscillator()
    if (type === 'noise') {
      source.buffer = noise
    } else {
      source.type = type
      source.frequency.value = hz
    }
    source.connect(out)
    return source
  }
  function note(bus, type, time, hz, peak, duration, attack = 0.008, endHz = hz) {
    const envelope = gain(bus)
    const source = voice(envelope, type, hz)
    if (endHz !== hz) {
      source.frequency.setValueAtTime(hz, time)
      source.frequency.exponentialRampToValueAtTime(endHz, time + duration * 0.72)
    }
    envelope.gain.setValueAtTime(0, time)
    envelope.gain.linearRampToValueAtTime(peak, time + attack)
    envelope.gain.exponentialRampToValueAtTime(0.0001, time + duration)
    source.start(time)
    source.stop(time + duration)
  }

  // Two overlapping crank orders through a load-dependent exhaust filter.
  const motor = gain(effects)
  const exhaust = filter(motor, 'lowpass', 500, 0.8)
  const fundamental = voice(exhaust, 'triangle', 30)
  const pulses = voice(gain(exhaust, 0.5), 'sawtooth', 60)
  fundamental.start()
  pulses.start()
  function noiseBand(hz, q) {
    const level = gain(effects)
    const band = filter(level, 'bandpass', hz, q)
    const loop = voice(band, 'noise')
    loop.loop = true
    loop.start(0, Math.random())
    return { gain: level.gain, frequency: band.frequency }
  }
  const wind = noiseBand(350, 0.45)
  const tyres = noiseBand(1180, 8)
  const boost = noiseBand(2800, 0.9)
  const thud = filter(effects, 'lowpass', 900, 0.7)

  let session, countdown, gear, lastHit
  function drive(state) {
    const car = state.cars[0]
    const now = ctx.currentTime
    const speed = Math.min(1, Math.abs(car.speed) / 80)
    const rpm = car.rpm / 8000
    const load = Math.max(0, car.load || 0)
    const slip = car.airborne ? 0 : Math.max(car.drift, car.brake * speed * 0.52)
    glide(fundamental.frequency, car.rpm / 30)
    glide(pulses.frequency, car.rpm / 15 + 1.4)
    glide(exhaust.frequency, 270 + rpm * 930 + load * 1800)
    glide(motor.gain, 0.062 + 0.11 * rpm + load * 0.25)
    glide(wind.frequency, 260 + speed * 600)
    glide(wind.gain, 0.26 * speed ** 2)
    glide(tyres.frequency, 920 + speed * 480 + slip * 160)
    glide(tyres.gain, 0.52 * slip * Math.min(1, speed * 5))
    glide(boost.gain, car.boosting ? 0.21 : 0, 0.09)

    if (session !== state) {
      session = state
      gear = car.gear
      lastHit = -1
      countdown = Infinity
    }
    const tick = Math.ceil(state.countdown || 0)
    if (tick !== countdown && (tick || countdown !== Infinity)) {
      note(effects, 'sine', now, tick ? 622 : 932, 0.19, tick ? 0.25 : 0.65)
    }
    countdown = tick
    if (gear !== car.gear) {
      gear = car.gear
      note(thud, 'noise', now, 0, 0.23, 0.13)
      note(effects, 'triangle', now, 140, 0.12, 0.13, 0.004, 65)
    }
    if (now - lastHit < 0.13) return
    for (const hit of state.collisions) {
      if (hit.id !== car.id && hit.other !== car.id) continue
      const strength = 0.12 + hit.intensity * 0.45
      note(thud, 'noise', now, 0, strength, 0.47)
      note(effects, 'sine', now, 108, strength, 0.34, 0.005, 32)
      lastHit = now
      break
    }
  }

  // Original eight-bar motif. Menu leaves space between notes. Racing doubles
  // the bass pulse and brings the upper arpeggio forward over a four-on-the-floor kick.
  const chords = [
    [53, 56, 60, 67],
    [49, 56, 60, 65],
    [51, 55, 58, 65],
    [48, 55, 58, 63],
  ]
  const melody = [1, 3, 2, 1, 0, 2, 1, 3, 2, 1, 0, 1, 2, 3, 1, 0]
  const pitch = (midi) => 440 * 2 ** ((midi - 69) / 12)
  const pads = [-0.24, 0.52, -0.55, 0.31].map((pan) => {
    if (!ctx.createStereoPanner) return score
    const position = ctx.createStereoPanner()
    position.pan.value = pan
    position.connect(score)
    return position
  })
  const hat = filter(music, 'highpass', 7000, 0.6)
  const snare = filter(music, 'bandpass', 1500, 0.7)
  let nextBeat = 0,
    step = 0
  function soundtrack(racing) {
    const now = ctx.currentTime
    const eighth = 30 / (racing ? 126 : 88)
    // Schedule on the audio clock; never replay a backlog after a dropped frame.
    if (nextBeat < now) nextBeat = now + 0.01
    while (nextBeat < now + 0.18) {
      const t = nextBeat
      const chord = chords[Math.floor(step / 16)]
      const beat = step % 8
      if (beat === 0) {
        chord.forEach((key, i) => note(pads[i], 'triangle', t, pitch(key), 0.095, eighth * 13, 0.24))
      }
      if (racing || beat % 2 === 0) {
        const key = chord[melody[step % 16]]
        note(score, 'sine', t, pitch(key + 12), racing ? 0.105 : 0.086, eighth * 3, 0.036)
        const bass = chord[0] - (beat === 7 ? 0 : 12)
        note(score, 'triangle', t, pitch(bass), 0.19, eighth * 2, 0.014)
      }
      if (beat % (racing ? 2 : 4) === 0) {
        note(score, 'sine', t, 122, 0.33, 0.29, 0.005, 43)
      }
      if (beat % 4 === 2) note(snare, 'noise', t, 0, 0.16, 0.23)
      if (beat % 2) note(hat, 'noise', t, 0, racing ? 0.045 : 0.024, 0.085)
      step = (step + 1) % 64
      nextBeat += eighth
    }
  }

  function update(state, settings) {
    volume(settings)
    const active = state?.phase === 'countdown' || state?.phase === 'racing'
    const paused = state?.phase === 'paused'
    glide(effects.gain, active ? 1 : 0)
    glide(music.gain, paused ? 0 : settings.music)
    if (active) drive(state)
    else if (!paused) session = null
    if (!paused && settings.music && settings.volume) soundtrack(active)
  }
  return { volume, update }
}
