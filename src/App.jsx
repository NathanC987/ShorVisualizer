import React, { useEffect, useMemo, useRef, useState } from 'react'
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Cell,
  ResponsiveContainer,
} from 'recharts'
import { Play, Pause, SkipForward, RotateCcw, Sparkles, TimerReset } from 'lucide-react'

const PHASES = [
  'Pre-checks',
  'Register init',
  'Superposition',
  'Mod exp',
  'QFT',
  'Measurement',
  'Post-process',
]

const PRESETS = [
  { name: 'Classic 15', N: 15, a: 7 },
  { name: 'Small 21', N: 21, a: 4 },
  { name: 'Medium 35', N: 35, a: 6 },
  { name: 'Larger 143', N: 143, a: 2 },
]

const STEP_COUNTS = [4, 3, 4, 4, 4, 4, 4]

const COLORS = ['#00f5ff', '#ffb700', '#2ed573', '#7b68ee', '#ff6b6b', '#00d1b2', '#f7b731']

function gcd(a, b) {
  a = Math.abs(a)
  b = Math.abs(b)
  while (b) [a, b] = [b, a % b]
  return a
}

function modPow(base, exp, mod) {
  let result = 1n
  let b = BigInt(base) % BigInt(mod)
  let e = BigInt(exp)
  const m = BigInt(mod)
  while (e > 0n) {
    if (e & 1n) result = (result * b) % m
    b = (b * b) % m
    e >>= 1n
  }
  return Number(result)
}

function isPrime(n) {
  if (n < 2) return false
  if (n % 2 === 0) return n === 2
  for (let i = 3; i * i <= n; i += 2) {
    if (n % i === 0) return false
  }
  return true
}

function bitLength(n) {
  return Math.ceil(Math.log2(Math.max(2, n)))
}

function continuedFractions(numerator, denominator, maxDenominator = 1000) {
  const convergents = []
  let [p0, p1] = [1, 0]
  let [q0, q1] = [0, 1]
  let a = numerator
  let b = denominator
  while (b > 0) {
    const quot = Math.floor(a / b)
    ;[a, b] = [b, a - quot * b]
    ;[p0, p1] = [p1, quot * p1 + p0]
    ;[q0, q1] = [q1, quot * q1 + q0]
    convergents.push({ p: p1, q: q1, quot })
    if (q1 > maxDenominator) break
  }
  return convergents
}

function findPeriod(a, N) {
  let value = 1
  for (let r = 1; r <= N; r += 1) {
    value = (value * a) % N
    if (value === 1) return r
  }
  return null
}

function buildPeriodicSignal(period, size) {
  const signal = new Array(size).fill(0)
  if (!period) return signal
  for (let i = 0; i < size; i += period) signal[i] = 1
  return signal
}

function dft(signal) {
  const N = signal.length
  return signal.map((_, k) => {
    let re = 0
    let im = 0
    for (let n = 0; n < N; n += 1) {
      const angle = (-2 * Math.PI * k * n) / N
      re += signal[n] * Math.cos(angle)
      im += signal[n] * Math.sin(angle)
    }
    return { re: re / N, im: im / N }
  })
}

function formatDuration(ms) {
  if (!Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${ms.toFixed(0)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

function randomCoprime(N) {
  for (let i = 2; i < N; i += 1) {
    if (gcd(i, N) === 1) return i
  }
  return 2
}

function pickMeasuredValue(probabilities) {
  const total = probabilities.reduce((sum, p) => sum + p, 0)
  if (total <= 0) return 0
  let roll = Math.random() * total
  for (let i = 0; i < probabilities.length; i += 1) {
    roll -= probabilities[i]
    if (roll <= 0) return i
  }
  return probabilities.length - 1
}

function App() {
  const [N, setN] = useState(15)
  const [a, setA] = useState(7)
  const [phase, setPhase] = useState(0)
  const [step, setStep] = useState(0)
  const [autoRun, setAutoRun] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [phaseTimings, setPhaseTimings] = useState(() =>
    PHASES.reduce((acc, name) => ({ ...acc, [name]: { elapsed: 0, steps: [] } }), {}),
  )
  const [graphHistories, setGraphHistories] = useState(() =>
    PHASES.reduce((acc, name) => ({ ...acc, [name]: [] }), {}),
  )
  const [operationsList, setOperationsList] = useState([])
  const [opIndex, setOpIndex] = useState(0)
  const [stateVector, setStateVector] = useState(null)
  const [smallSim, setSmallSim] = useState(true)
  const [runStart, setRunStart] = useState(null)
  const [phaseStart, setPhaseStart] = useState(null)
  const [stepStart, setStepStart] = useState(null)
  const [result, setResult] = useState({
    gcdResult: null,
    nBits: bitLength(15),
    qBits: 2 * bitLength(15),
    isPrime: false,
    period: null,
    measuredValue: null,
    candidatePeriods: [],
    factor1: null,
    factor2: null,
    failureReason: null,
  })

  const phaseCount = PHASES.length
  const currentPhaseName = PHASES[phase]
  const qBits = useMemo(() => Math.ceil(Math.log2(N * N)), [N])
  const nBits = useMemo(() => bitLength(N), [N])
  const totalQubits = qBits + nBits
  const gcdResult = useMemo(() => gcd(N, a), [N, a])
  const validInput = N >= 4 && N <= 999 && a > 1 && a < N
  const primeFlag = useMemo(() => isPrime(N), [N])
  const period = useMemo(() => (validInput && gcdResult === 1 ? findPeriod(a, N) : null), [a, N, gcdResult, validInput])

  const displaySize = useMemo(() => {
    const base = Math.min(256, Math.max(64, Math.pow(2, Math.min(qBits, 8))))
    return period ? Math.max(base, Math.min(512, period * 16)) : base
  }, [qBits, period])

  const periodicSignal = useMemo(() => buildPeriodicSignal(period || 1, displaySize), [period, displaySize])
  const freqVector = useMemo(() => dft(periodicSignal), [periodicSignal])
  const frequencyProbabilities = useMemo(
    () => freqVector.map((c) => c.re * c.re + c.im * c.im),
    [freqVector],
  )

  const measuredValue = useMemo(() => {
    if (phase < 5) return null
    return pickMeasuredValue(frequencyProbabilities)
  }, [frequencyProbabilities, phase])

  const candidatePeriods = useMemo(() => {
    if (measuredValue == null) return []
    const convergents = continuedFractions(measuredValue, displaySize, N)
    return convergents.map((c) => c.q).filter((q) => q > 0 && q <= N)
  }, [displaySize, measuredValue, N])

  useEffect(() => {
    setResult((prev) => ({
      ...prev,
      gcdResult,
      nBits,
      qBits,
      isPrime: primeFlag,
      period,
      measuredValue,
      candidatePeriods,
      factor1: prev.factor1,
      factor2: prev.factor2,
    }))
  }, [candidatePeriods, gcdResult, measuredValue, nBits, period, primeFlag, qBits])

  const runElapsed = runStart ? performance.now() - runStart : 0
  const phaseElapsed = phaseStart ? performance.now() - phaseStart : 0
  const stepElapsed = stepStart ? performance.now() - stepStart : 0

  const phaseData = useMemo(() => {
    const items = []
    if (phase === 0) {
      items.push({ label: `gcd(${a}, ${N})`, value: gcdResult })
      if (primeFlag) items.push({ label: 'Prime check', value: 1 })
    }
    if (phase === 2) {
      const count = Math.min(32, Math.pow(2, Math.min(qBits, 5)))
      for (let i = 0; i < count; i += 1) items.push({ label: i.toString(2).padStart(Math.min(qBits, 5), '0'), value: 1 / count })
    }
    if (phase === 3) {
      const count = Math.min(64, displaySize)
      for (let x = 0; x < count; x += 1) items.push({ x, y: modPow(a, x, N) })
    }
    if (phase === 4) {
      const count = Math.min(96, displaySize)
      for (let i = 0; i < count; i += 1) items.push({ x: i, p: frequencyProbabilities[i] || 0 })
    }
    return items
  }, [N, a, displaySize, frequencyProbabilities, gcdResult, phase, primeFlag, qBits])

  // Build a list of operations for the given phase to show step-by-step
  function buildOperationsForPhase(phaseIdx, ctx) {
    const ops = []
    if (phaseIdx === 2) {
      for (let i = 0; i < ctx.qBits; i++) ops.push({ type: 'H', target: i, label: `H on q${i}` })
    }
    if (phaseIdx === 3) {
      // modular exponentiation table build operations (sample a subset if large)
      const limit = Math.min(64, ctx.displaySize)
      for (let x = 0; x < limit; x++) ops.push({ type: 'MODEXP', x, value: modPow(ctx.a, x, ctx.N), label: `compute a^${x} mod N` })
      if (ctx.displaySize > limit) ops.push({ type: 'MODEXP_SUMMARY', label: `... and ${ctx.displaySize - limit} more entries (binned)` })
    }
    if (phaseIdx === 4) {
      // QFT sequence: H on each qubit and controlled-Rk
      for (let i = 0; i < ctx.qBits; i++) {
        ops.push({ type: 'H', target: i, label: `H on q${i}` })
        for (let k = 2; k <= ctx.qBits - i; k++) ops.push({ type: 'R', control: i + k - 1, target: i, k, label: `R_${k} between q${i+k-1}→q${i}` })
      }
      for (let i = 0; i < Math.floor(ctx.qBits / 2); i++) ops.push({ type: 'SWAP', a: i, b: ctx.qBits - 1 - i, label: `SWAP q${i} ↔ q${ctx.qBits - 1 - i}` })
    }
    if (phaseIdx === 5) {
      ops.push({ type: 'MEASURE', label: 'Measure input register' })
      ops.push({ type: 'CF', label: 'Continued fractions extraction' })
    }
    if (phaseIdx === 6) {
      ops.push({ type: 'GCD1', label: 'gcd(a^(r/2)-1, N)' })
      ops.push({ type: 'GCD2', label: 'gcd(a^(r/2)+1, N)' })
    }
    return ops
  }

  function generateExplanationForOp(op, phaseIdx) {
    if (!op) return `Snapshot after phase ${PHASES[phaseIdx]}`
    if (op.type === 'H') return `Apply Hadamard on qubit ${op.target}: creates superposition (|0>+|1>)/√2.`
    if (op.type === 'R') return `Apply controlled phase R_${op.k} with control q${op.control} and target q${op.target}: adds conditional phase.`
    if (op.type === 'SWAP') return `Swap qubit q${op.a} with q${op.b} to reverse bit order.`
    if (op.type === 'MODEXP') return `Compute a^${op.x} mod N = ${op.value} for oracle entanglement.`
    if (op.type === 'MODEXP_SUMMARY') return `Summary: modular exponentiation table completion (binned).`
    if (op.type === 'MEASURE') return `Measure the input register; collapses the superposition to a sampled value.`
    if (op.type === 'CF') return `Run continued fractions on the measured ratio to extract candidate periods.`
    if (op.type === 'GCD1') return `Compute gcd(a^{r/2}-1, N) to extract a non-trivial factor.`
    if (op.type === 'GCD2') return `Compute gcd(a^{r/2}+1, N) to extract the complementary factor.`
    return op.label || 'Operation'
  }

  // --- State-vector gate primitives (operate on arrays of complex {re,im}) ---
  function complexMul(a, b) { return { re: a.re * b.re - a.im * b.im, im: a.re * b.im + a.im * b.re } }
  function complexAdd(a, b) { return { re: a.re + b.re, im: a.im + b.im } }

  function applyH(sv, target, totalQ) {
    const size = sv.length
    const mask = 1 << target
    const out = new Array(size).fill(null).map(() => ({ re: 0, im: 0 }))
    const s = 0.7071067811865476
    for (let i = 0; i < size; i += 1) {
      if ((i & mask) !== 0) continue
      const j = i | mask
      const ai = sv[i]
      const aj = sv[j]
      // (|0> -> (|0> + |1>)/sqrt2), (|1> -> (|0> - |1>)/sqrt2)
      out[i] = { re: (ai.re + aj.re) * s, im: (ai.im + aj.im) * s }
      out[j] = { re: (ai.re - aj.re) * s, im: (ai.im - aj.im) * s }
    }
    return out
  }

  function applySwap(sv, aQ, bQ) {
    const size = sv.length
    const maskA = 1 << aQ
    const maskB = 1 << bQ
    const out = sv.map((c) => ({ re: c.re, im: c.im }))
    for (let i = 0; i < size; i++) {
      const bitA = (i & maskA) >> aQ
      const bitB = (i & maskB) >> bQ
      if (bitA !== bitB) {
        const j = (i ^ maskA) ^ maskB
        out[j] = { re: sv[i].re, im: sv[i].im }
      }
    }
    return out
  }

  function applyControlledPhase(sv, controlQ, targetQ, k) {
    const size = sv.length
    const maskC = 1 << controlQ
    const maskT = 1 << targetQ
    const angle = Math.PI / Math.pow(2, k - 1)
    const cre = Math.cos(angle)
    const cim = Math.sin(angle)
    const out = sv.map((c) => ({ re: c.re, im: c.im }))
    for (let i = 0; i < size; i++) {
      if ((i & maskC) && (i & maskT)) {
        const cur = out[i]
        const nr = cur.re * cre - cur.im * cim
        const ni = cur.re * cim + cur.im * cre
        out[i] = { re: nr, im: ni }
      }
    }
    return out
  }

  function applyOracleModExp(sv, aVal, Nval, qBitsLocal, nBitsLocal) {
    const size = sv.length
    const out = new Array(size).fill(null).map(() => ({ re: 0, im: 0 }))
    const maskY = (1 << nBitsLocal) - 1
    for (let idx = 0; idx < size; idx++) {
      const x = idx >> nBitsLocal
      const y = idx & maskY
      const fx = modPow(aVal, x, Nval)
      const newY = (y + fx) & maskY
      const newIdx = (x << nBitsLocal) | newY
      out[newIdx] = { re: sv[idx].re, im: sv[idx].im }
    }
    return out
  }

  function amplitudesToProbabilities(sv) {
    return sv.map((c) => c.re * c.re + c.im * c.im)
  }

  // Apply the next operation from operationsList when opIndex changes
  useEffect(() => {
    if (operationsList.length === 0) return
    const idx = Math.max(0, opIndex - 1)
    const op = operationsList[idx]
    if (!op) return
    // if we don't have a state-vector (large N), store symbolic snapshot
    if (!stateVector) {
      const explanation = generateExplanationForOp(op, phase)
      setGraphHistories((prev) => ({ ...prev, [currentPhaseName]: [...prev[currentPhaseName], { data: phaseData, opLabel: op.label, explanation }] }))
      return
    }
    // gate-level simulation
    setStateVector((prev) => {
      if (!prev) return prev
      let next = prev
      const totalQ = qBits + nBits
      if (op.type === 'H') {
        next = applyH(prev, op.target, totalQ)
      } else if (op.type === 'R') {
        next = applyControlledPhase(prev, op.control, op.target, op.k)
      } else if (op.type === 'SWAP') {
        next = applySwap(prev, op.a, op.b)
      } else if (op.type === 'MODEXP') {
        next = applyOracleModExp(prev, a, N, qBits, nBits)
      } else if (op.type === 'MEASURE') {
        const probs = new Array(1 << qBits).fill(0)
        const maskY = (1 << nBits) - 1
        for (let i = 0; i < prev.length; i++) {
          const x = i >> nBits
          const p = prev[i].re * prev[i].re + prev[i].im * prev[i].im
          probs[x] += p
        }
        const m = pickMeasuredValue(probs)
        const out = prev.map((c, idx) => {
          const x = idx >> nBits
          if (x === m) return { re: c.re, im: c.im }
          return { re: 0, im: 0 }
        })
        next = out
      }
      const probs = amplitudesToProbabilities(next)
      const marg = new Array(1 << qBits).fill(0)
      for (let i = 0; i < next.length; i++) {
        const x = i >> nBits
        marg[x] += probs[i]
      }
      const explanation = generateExplanationForOp(op, phase)
      setGraphHistories((prevG) => ({ ...prevG, [currentPhaseName]: [...prevG[currentPhaseName], { data: marg, opLabel: op.label, explanation }] }))
      return next
    })
  }, [opIndex])

  useEffect(() => {
    setRunStart(performance.now())
    setPhaseStart(performance.now())
    setStepStart(performance.now())
  }, [])

  useEffect(() => {
    setPhaseStart(performance.now())
    setStep(0)
    setStepStart(performance.now())
    // build operations for this phase
    setOpIndex(0)
    setOperationsList(buildOperationsForPhase(phase, { qBits, nBits, N, a, displaySize }))
  }, [phase])

  useEffect(() => {
    if (!autoRun) return undefined
    const interval = setInterval(() => {
      const maxStep = STEP_COUNTS[phase]
      if (step < maxStep - 1) {
        const now = performance.now()
        const stepDuration = now - (stepStart || now)
        setPhaseTimings((prev) => ({
          ...prev,
          [currentPhaseName]: {
            ...prev[currentPhaseName],
            steps: [...prev[currentPhaseName].steps, stepDuration],
          },
        }))
        setStep((s) => s + 1)
        setStepStart(now)
        return
      }
      handleAdvancePhase()
    }, 850 / speed)
    return () => clearInterval(interval)
  }, [autoRun, currentPhaseName, phase, speed, step, stepStart])

  function recordPhaseStep() {
    const now = performance.now()
    const duration = now - (stepStart || now)
    setPhaseTimings((prev) => ({
      ...prev,
      [currentPhaseName]: {
        ...prev[currentPhaseName],
        steps: [...prev[currentPhaseName].steps, duration],
      },
    }))
    // snapshot current visualization data so graphs persist (store explanation)
    const op = operationsList[Math.max(0, opIndex - 1)]
    const explanation = generateExplanationForOp(op, phase)
    setGraphHistories((prev) => ({
      ...prev,
      [currentPhaseName]: [...prev[currentPhaseName], { data: phaseData, opLabel: op?.label || `${currentPhaseName} snapshot`, explanation }],
    }))
    // advance op pointer if we have operations defined
    setOpIndex((i) => Math.min(i + 1, operationsList.length))
    setStepStart(now)
  }

  function handleAdvanceStep() {
    const maxStep = STEP_COUNTS[phase]
    if (step < maxStep - 1) {
      recordPhaseStep()
      setStep((s) => s + 1)
      return
    }
    handleAdvancePhase()
  }

  function handleAdvancePhase() {
    const now = performance.now()
    const phaseElapsedMs = now - (phaseStart || now)
    const finalStepDuration = now - (stepStart || now)
    setPhaseTimings((prev) => ({
      ...prev,
      [currentPhaseName]: {
        elapsed: prev[currentPhaseName].elapsed + phaseElapsedMs,
        steps: [...prev[currentPhaseName].steps, finalStepDuration],
      },
    }))

    if (phase === 0 && gcdResult > 1) {
      setResult((prev) => ({
        ...prev,
        factor1: gcdResult,
        factor2: N / gcdResult,
        failureReason: null,
      }))
      setPhase(6)
      return
    }

    if (phase === 0 && primeFlag) {
      setResult((prev) => ({ ...prev, failureReason: 'N is prime, so no non-trivial factors exist.' }))
      setPhase(6)
      return
    }

    if (phase < phaseCount - 1) {
      setPhase((p) => p + 1)
    } else {
      setAutoRun(false)
    }
    setPhaseStart(now)
    setStepStart(now)
  }

  function handlePreset(preset) {
    setN(preset.N)
    setA(preset.a)
    setPhase(0)
    setStep(0)
    setAutoRun(false)
    setRunStart(performance.now())
    setPhaseStart(performance.now())
    setStepStart(performance.now())
    setResult((prev) => ({
      ...prev,
      factor1: null,
      factor2: null,
      failureReason: null,
      measuredValue: null,
      candidatePeriods: [],
    }))
  }

  function resetRun() {
    setPhase(0)
    setStep(0)
    setAutoRun(false)
    setRunStart(performance.now())
    setPhaseStart(performance.now())
    setStepStart(performance.now())
    setResult((prev) => ({
      ...prev,
      factor1: null,
      factor2: null,
      failureReason: null,
      measuredValue: null,
      candidatePeriods: [],
    }))
  }

  function calculateResult() {
    if (result.factor1 && result.factor2) return
    if (period && period % 2 === 0) {
      const x = modPow(a, period / 2, N)
      if (x !== N - 1) {
        const f1 = gcd(x - 1, N)
        const f2 = gcd(x + 1, N)
        if (f1 > 1 && f2 > 1) {
          setResult((prev) => ({ ...prev, factor1: f1, factor2: f2, failureReason: null }))
          return
        }
      }
    }
    setResult((prev) => ({
      ...prev,
      failureReason: 'This run did not yield factors. Try another a value or rerun the phases.',
    }))
  }

  useEffect(() => {
    if (phase === 6) calculateResult()
  }, [phase])

  const totalElapsed = Object.values(phaseTimings).reduce((sum, p) => sum + (p.elapsed || 0), 0) + phaseElapsed

  const currentStepList = phaseTimings[currentPhaseName]?.steps || []

  const [selectedSnapshot, setSelectedSnapshot] = useState(null)

  return (
    <div className="app-shell">
      <header className="topbar">
        <div>
          <div className="brand"><Sparkles size={18} /> Shor's Lab</div>
          <div className="subtitle">Interactive quantum factoring visualizer</div>
        </div>
        <div className="controls-row">
          <label>
            N
            <input type="number" min="4" max="999" value={N} onChange={(e) => setN(Math.max(4, Math.min(999, Number(e.target.value) || 4)))} />
          </label>
          <label>
            a
            <input type="number" min="2" max={Math.max(2, N - 1)} value={a} onChange={(e) => setA(Math.max(2, Math.min(N - 1, Number(e.target.value) || 2)))} />
          </label>
          <button className="ghost" onClick={() => setA(randomCoprime(N))}>Auto a</button>
          <button className={autoRun ? 'primary active' : 'primary'} onClick={() => setAutoRun((v) => !v)}>{autoRun ? <><Pause size={16} /> Pause</> : <><Play size={16} /> Auto</>}</button>
          <button className="ghost" onClick={handleAdvanceStep}><SkipForward size={16} /> Step</button>
          <button className="ghost" onClick={resetRun}><RotateCcw size={16} /> Reset</button>
          <label>
            Speed
            <input type="range" min="0.5" max="3" step="0.5" value={speed} onChange={(e) => setSpeed(Number(e.target.value))} />
          </label>
        </div>
      </header>

      <section className="preset-strip">
        {PRESETS.map((preset) => (
          <button key={preset.name} className="preset" onClick={() => handlePreset(preset)}>
            {preset.name}<span>{preset.N} / {preset.a}</span>
          </button>
        ))}
      </section>

      <section className="status-strip">
        <div className="status-card"><span>Phase</span><strong>{phase + 1} / {phaseCount}</strong><small>{currentPhaseName}</small></div>
        <div className="status-card"><span>Qubits</span><strong>{totalQubits}</strong><small>q={qBits}, n={nBits}</small></div>
        <div className="status-card"><span>gcd</span><strong>{gcdResult}</strong><small>{gcdResult > 1 ? 'Trivial factor' : 'Coprime'}</small></div>
        <div className="status-card"><span>Run time</span><strong>{formatDuration(runElapsed)}</strong><small>total elapsed</small></div>
        <div className="status-card"><span>Phase time</span><strong>{formatDuration(phaseElapsed)}</strong><small>current phase</small></div>
        <div className="status-card"><span>Step time</span><strong>{formatDuration(stepElapsed)}</strong><small>current step</small></div>
      </section>

      <main className="layout">
        <section className="panel circuit-panel">
          <div className="panel-title">Circuit view</div>
          <CircuitSvg phase={phase} step={step} nBits={nBits} qBits={qBits} a={a} N={N} operationsList={operationsList} opIndex={opIndex} />
        </section>

        <section className="panel viz-panel">
          <div className="panel-title">Visualization</div>
          <Visualization phase={phase} phaseData={phaseData} qBits={qBits} N={N} a={a} displaySize={displaySize} measuredValue={measuredValue} period={period} frequencyProbabilities={frequencyProbabilities} graphHistories={graphHistories} selectedSnapshot={selectedSnapshot} setSelectedSnapshot={setSelectedSnapshot} />
        </section>

        <section className="panel explain-panel">
          <div className="panel-title">Phase details</div>
          <div className="explain-block">
            <h3>{PHASES[phase]}</h3>
            <p>{phaseDescription(phase, N, a, gcdResult, period, result)}</p>
          </div>
          <div className="operations-box">
            <h4>Operations</h4>
            <div className="operations-list">
              {operationsList.length === 0 ? <div className="muted">No detailed operations for this phase.</div> : operationsList.map((op, idx) => (
                <div key={idx} className={`op-row ${idx === Math.max(0, opIndex - 1) ? 'active' : ''}`}>
                  <span className="op-label">{op.label}</span>
                  <span className="op-type">{op.type}</span>
                </div>
              ))}
            </div>
          </div>
          <div className="metrics-grid">
            <Metric label="Elapsed" value={formatDuration(phaseElapsed)} />
            <Metric label="Step" value={step + 1} />
            <Metric label="N bits" value={nBits} />
            <Metric label="q bits" value={qBits} />
          </div>
          <div className="timing-list">
            <h4>Step timings</h4>
            {currentStepList.length ? currentStepList.map((ms, idx) => (
              <div key={`${idx}-${ms}`} className="timing-row">
                <span>Step {idx + 1}</span>
                <strong>{formatDuration(ms)}</strong>
              </div>
            )) : <div className="muted">No completed steps yet.</div>}
          </div>
          <div className="timing-list">
            <h4>Phase summary</h4>
            {PHASES.map((name) => (
              <div key={name} className="timing-row">
                <span>{name}</span>
                <strong>{formatDuration(phaseTimings[name]?.elapsed || 0)}</strong>
              </div>
            ))}
          </div>
          <div className="result-box">
            <h4>Final result</h4>
            {result.factor1 && result.factor2 ? (
              <div className="factor-result">{N} = {result.factor1} × {result.factor2}</div>
            ) : result.failureReason ? (
              <div className="failure">{result.failureReason}</div>
            ) : (
              <div className="muted">Run the phases to reveal a factorization result.</div>
            )}
            <div className="muted">Total observed runtime: {formatDuration(totalElapsed)}</div>
          </div>
        </section>
      </main>
    </div>
  )
}

function Metric({ label, value }) {
  return (
    <div className="metric-card">
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  )
}

function CircuitSvg({ phase, step, nBits, qBits, a, N, operationsList = [], opIndex = 0 }) {
  const wires = []
  const total = qBits + nBits
  const width = 1200
  const height = Math.max(420, total * 28)
  for (let i = 0; i < total; i += 1) {
    const y = 40 + i * 28
    const isInput = i < qBits
    wires.push(
      <g key={i}>
        <line x1="110" y1={y} x2={width - 20} y2={y} className="wire" />
        <text x="18" y={y + 4} className="wire-label">{isInput ? `q${i}` : `x${i - qBits}`}</text>
        <text x="70" y={y + 4} className="ket">{isInput ? '|0⟩' : i === qBits ? '|1⟩' : '|0⟩'}</text>
      </g>,
    )
  }
  // determine currently active operation
  const activeOp = operationsList[Math.max(0, opIndex - 1)]

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="circuit-svg">
      {wires}
      <text x="110" y="20" className="register-label">Input register</text>
      <text x="110" y={40 + qBits * 28 - 8} className="register-label">Output register</text>

      {/* Hadamard gates on input qubits (left column) */}
      {phase >= 1 && (
        <g>
          {Array.from({ length: qBits }).map((_, i) => {
            const y = 40 + i * 28
            const isActive = activeOp && activeOp.type === 'H' && activeOp.target === i
            return (
              <g key={`H-${i}`}>
                <rect x="180" y={y - 14} width="36" height="28" rx="6" className={`gate gate-h ${isActive ? 'active-gate' : ''}`} />
                <text x="198" y={y + 5} className="gate-text">H</text>
              </g>
            )
          })}
        </g>
      )}

      {/* Oracle box */}
      {phase >= 2 && (
        <g>
          <rect x="300" y={40 + (qBits - 1) * 14} width="120" height="140" rx="12" className={`gate gate-oracle ${activeOp && activeOp.type && activeOp.type.startsWith('MODEXP') ? 'active-gate' : ''}`} />
          <text x="360" y={120} textAnchor="middle" className="gate-text">Uₐ</text>
          <text x="360" y={140} textAnchor="middle" className="gate-small">a^x mod N</text>
          <text x="360" y={160} textAnchor="middle" className="gate-small">a={a}, N={N}</text>
        </g>
      )}

      {/* QFT controls/rotations (rendered near middle) */}
      {phase >= 3 && (
        <g>
          {Array.from({ length: Math.min(6, qBits) }).map((_, i) => {
            const y = 60 + i * 28
            const isActive = activeOp && activeOp.type === 'R' && activeOp.target === i
            return (
              <g key={`R-${i}`}>
                <line x1="480" y1={y} x2="580" y2={y} className="wire phase-wire" />
                <circle cx="500" cy={y} r="6" className={`control-dot ${isActive ? 'active-gate' : ''}`} />
                <rect x="560" y={y - 14} width="40" height="28" rx="6" className={`gate gate-phase ${isActive ? 'active-gate' : ''}`} />
                <text x="580" y={y + 11} textAnchor="middle" className="gate-text">R</text>
              </g>
            )
          })}
        </g>
      )}

      {/* Measurement gate */}
      {phase >= 4 && (
        <g>
          <rect x="660" y="50" width="46" height="30" rx="6" className={`gate gate-measure ${activeOp && activeOp.type === 'MEASURE' ? 'active-gate' : ''}`} />
          <text x="683" y="70" textAnchor="middle" className="gate-text">M</text>
        </g>
      )}

      {/* Post-processing block */}
      {phase >= 5 && (
        <g>
          <rect x="760" y="50" width="120" height="48" rx="10" className={`gate gate-post ${activeOp && (activeOp.type === 'CF' || activeOp.type.startsWith('GCD')) ? 'active-gate' : ''}`} />
          <text x="820" y="75" textAnchor="middle" className="gate-text">CF</text>
        </g>
      )}
    </svg>
  )
}

function Visualization({ phase, phaseData, qBits, N, a, displaySize, measuredValue, period, frequencyProbabilities }) {
  // accept histories if provided
  function VizWrapper({ graphHistories, selectedSnapshot, setSelectedSnapshot }) {
    const histories = graphHistories?.[PHASES[phase]] || []
    return (
      <div>
        {histories.length === 0 ? (
          <div className="chart-frame"><ResponsiveContainer width="100%" height="100%"><BarChart data={(phaseData||[]).map((v,i)=>({name:i,value:v}))}><CartesianGrid strokeDasharray="3 3" stroke="#233" /><XAxis dataKey="name" stroke="#8fb3c9" /><YAxis stroke="#8fb3c9" /><Tooltip /><Bar dataKey="value" fill="#00f5ff" /></BarChart></ResponsiveContainer></div>
        ) : (
          histories.map((snap, idx) => (
            <div key={idx} className="snapshot-item">
              <div className="chart-frame"><ResponsiveContainer width="100%" height={160}><BarChart data={(snap.data||[]).map((v,i)=>({name:i,value:v}))}><CartesianGrid strokeDasharray="3 3" stroke="#233" /><XAxis dataKey="name" stroke="#8fb3c9" /><YAxis stroke="#8fb3c9" /><Tooltip /><Bar dataKey="value" fill="#00f5ff" /></BarChart></ResponsiveContainer></div>
              <div className="snapshot-explain"><strong>{snap.opLabel}</strong>: {snap.explanation}</div>
            </div>
          ))
        )}
        <SnapshotGallery histories={histories} selected={selectedSnapshot} setSelected={setSelectedSnapshot} />
      </div>
    )
  }
  if (phase === 0) {
    return (
      <div className="viz-stack">
        <SimpleChart data={phaseData} kind="gcd" />
        <div className="big-callout">Phase 0 validates input and can reveal a factor immediately.</div>
      </div>
    )
  }

  if (phase === 1) {
    return (
      <div className="viz-stack">
        <div className="grid-info">
          <div className="info-card"><strong>q</strong><span>{qBits}</span></div>
          <div className="info-card"><strong>n</strong><span>{bitLength(N)}</span></div>
          <div className="info-card"><strong>2^q</strong><span>{Math.pow(2, qBits).toLocaleString()}</span></div>
        </div>
        <div className="big-callout">Registers are sized so 2^q &gt; N^2 and the input register can resolve the period.</div>
      </div>
    )
  }

  if (phase === 2) {
    const data = phaseData.map((d, idx) => ({ name: d.label, p: d.value, idx }))
    return (
      <div className="viz-stack">
        <div className="chart-frame"><ResponsiveContainer width="100%" height="100%"><BarChart data={data}><CartesianGrid strokeDasharray="3 3" stroke="#233" /><XAxis dataKey="name" hide /><YAxis domain={[0, 1]} stroke="#8fb3c9" /><Tooltip /><Bar dataKey="p"><Cell fill="#00f5ff" /></Bar></BarChart></ResponsiveContainer></div>
        <div className="big-callout">Hadamard layers create a uniform superposition across the input register.</div>
      </div>
    )
  }

  if (phase === 3) {
    const data = phaseData.map((d) => ({ x: d.x, y: d.y }))
    return (
      <div className="viz-stack">
        <div className="chart-frame"><ResponsiveContainer width="100%" height="100%"><LineChart data={data}><CartesianGrid strokeDasharray="3 3" stroke="#233" /><XAxis dataKey="x" stroke="#8fb3c9" /><YAxis stroke="#8fb3c9" /><Tooltip /><Line type="stepAfter" dataKey="y" stroke="#ffb700" dot={false} strokeWidth={2} /></LineChart></ResponsiveContainer></div>
        <div className="big-callout">The modular exponentiation oracle exposes the repeating structure in a^x mod N.</div>
      </div>
    )
  }

  if (phase === 4) {
    return (
      <div className="viz-stack">
        <VizWrapper />
        <div className="big-callout">Inverse QFT concentrates probability at frequencies tied to the hidden period.</div>
      </div>
    )
  }

  if (phase === 5) {
    const data = frequencyProbabilities.slice(0, Math.min(96, displaySize)).map((p, x) => ({ x, p }))
    return (
      <div className="viz-stack">
        <div className="chart-frame"><ResponsiveContainer width="100%" height="100%"><ScatterChart><CartesianGrid strokeDasharray="3 3" stroke="#233" /><XAxis dataKey="x" type="number" stroke="#8fb3c9" /><YAxis dataKey="p" type="number" stroke="#8fb3c9" /><Tooltip /><Scatter data={data} fill="#00f5ff" /></ScatterChart></ResponsiveContainer></div>
        <div className="big-callout">Measured value: {measuredValue ?? '—'}; candidate period preview: {period ?? '—'}</div>
      </div>
    )
  }

  return (
    <div className="viz-stack">
      <div className="result-banner">{period ? `Period r = ${period}` : 'Classical post-processing resolves the factors or explains failure.'}</div>
      <div className="big-callout">The final gcd checks recover the non-trivial factors when the period is usable.</div>
    </div>
  )
}

function SimpleChart({ data, kind }) {
  return (
    <div className="chart-frame">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data.map((d, idx) => ({ ...d, idx }))}>
          <CartesianGrid strokeDasharray="3 3" stroke="#233" />
          <XAxis dataKey="label" stroke="#8fb3c9" hide />
          <YAxis stroke="#8fb3c9" />
          <Tooltip />
          <Bar dataKey="value">
            {data.map((entry, idx) => <Cell key={idx} fill={kind === 'gcd' ? '#ffb700' : COLORS[idx % COLORS.length]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}

function SnapshotGallery({ histories, selected, setSelected }) {
  if (!histories || histories.length === 0) return <div className="muted">No snapshots yet.</div>
  return (
    <div className="snapshot-gallery">
      {histories.map((h, idx) => (
        <div key={idx} className={`snapshot-thumb ${selected === idx ? 'selected' : ''}`} onClick={() => setSelected(idx)}>
          <div className="thumb-label">{idx + 1}</div>
          <div className="thumb-mini">{(h.data||[]).slice(0,8).map((v,i)=>` ${Math.round((v||0)*100)}`)}</div>
        </div>
      ))}
    </div>
  )
}

function phaseDescription(phase, N, a, gcdResult, period, result) {
  if (phase === 0) {
    if (gcdResult > 1) return `gcd(${a}, ${N}) = ${gcdResult}, so a factor is already known.`
    if (isPrime(N)) return `${N} appears prime, so Shor's algorithm does not apply to factorization.`
    return `Inputs are checked first. When gcd(a, N) = 1, the quantum phases can begin.`
  }
  if (phase === 1) return `The registers are sized with q = ceil(log2(N^2)) to satisfy the period-resolution condition.`
  if (phase === 2) return `Hadamard gates spread the input register into a uniform superposition.`
  if (phase === 3) return `The oracle maps |x⟩|0⟩ → |x⟩|a^x mod N⟩ and reveals the repeating structure.`
  if (phase === 4) return `The inverse QFT turns periodic structure into sharp frequency peaks.`
  if (phase === 5) return `The measurement collapses the state and continued fractions recover candidate periods.`
  if (phase === 6) {
    if (result.factor1 && result.factor2) return `Final gcd checks return ${result.factor1} and ${result.factor2}.`
    if (result.failureReason) return result.failureReason
    return period ? `Classical post-processing tests r = ${period}.` : 'Waiting for a usable period.'
  }
  return ''
}

export default App
