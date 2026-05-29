# Shor's Algorithm Interactive Virtual Lab — Full Implementation Plan

## Overview

Build a single-file React `.jsx` artifact: a fully interactive, animated virtual quantum lab
that walks users through every phase of Shor's algorithm step by step, with live circuit
diagrams, probability plots, period graphs, and classical post-processing visualizations.

---

## Tech Stack

| Concern | Choice | Reason |
|---|---|---|
| Framework | React (JSX artifact) | Stateful UI, component decomposition |
| Charts/Plots | Recharts | Built-in; handles bar charts, line charts, scatter |
| Circuit diagrams | Custom SVG (inline) | Full control over qubit wire layout and gate rendering |
| Animation | CSS transitions + React state ticks | No extra deps; smooth enough for educational use |
| Math | Inline JS (no mathjs needed) | GCD, modular exponentiation, continued fractions are simple |
| Icons | lucide-react | Gate labels, UI icons |
| Style | Tailwind + CSS variables | Cohesive dark "quantum lab" theme |

**Aesthetic direction**: Dark matter observatory — deep navy/black background, electric cyan
accent (#00f5ff), amber highlights (#ffb700), monospace font for register values, subtle
scanline/grid texture on the background. Feels like a real physics simulation tool.

---

## Application State Architecture

```js
const initialState = {
  // Inputs
  N: null,           // number to factor (up to 999)
  a: null,           // base chosen by user or auto-suggested

  // Algorithm execution state
  currentPhase: 0,   // 0-6, drives which panel is active
  isRunning: false,
  speed: 1,          // animation speed multiplier

  // Phase 0 – Classical pre-check
  gcdResult: null,
  isValidInput: false,

  // Phase 1 – Qubit sizing
  n_qubits: null,    // ceil(log2(N))
  q_register_size: null,  // 2 * n_qubits (input register)
  x_register_size: null,  // n_qubits (output register)

  // Phase 2 – Superposition (Hadamard)
  hadamardStep: 0,           // which qubit the H gate is currently on (animated)
  superpositionAmplitudes: [], // array of 2^q length, all equal

  // Phase 3 – Modular exponentiation
  modExpTable: [],   // [{x, value: a^x mod N}] for x = 0..2^q-1
  modExpStep: 0,     // current x being computed (animated)
  jointState: [],    // [{inputState, outputState, amplitude}]

  // Phase 4 – QFT
  qftStep: 0,
  frequencyAmplitudes: [],   // post-QFT probability amplitudes
  peakFrequencies: [],       // detected peaks

  // Phase 5 – Measurement & Period
  measuredValue: null,
  candidatePeriods: [],      // from continued fractions
  period: null,              // confirmed period r

  // Phase 6 – Classical post-processing
  factor1: null,
  factor2: null,
  success: false,
}
```

---

## Phase Definitions (7 Phases Total)

### Phase 0 – Input & Classical Pre-checks

**UI Elements:**
- Large N input (slider + number field, range 4–999)
- Auto-suggest button for a (picks random a coprime to N)
- Manual a input with validation
- GCD computation shown step-by-step: `gcd(a, N) = ?`
- If gcd ≠ 1: display "Lucky! Factor found trivially: gcd = X" and jump to result
- If N is even: display "N is even, factor is 2" immediately
- If N is prime: warn user
- "Begin Quantum Phase →" CTA button

**Visualizations:**
- Number line showing N with a marked on it
- GCD Euclidean algorithm trace (table showing each step of the extended Euclidean alg)
- Coprimality badge: green ✓ or red ✗

---

### Phase 1 – Qubit Register Initialization

**Algorithm logic:**
```
n = ceil(log2(N))           // bits to represent N
q = 2 * n                   // input register size (needs 2n qubits for accuracy)
Total qubits = q + n        // q input + n output
```

**UI Elements:**
- Animated qubit wire diagram built from SVG
- Each qubit line appears one at a time with a fade-in
- Label shows: "Input register: q qubits" and "Output register: n qubits"
- Each qubit starts labeled |0⟩

**Circuit diagram spec (SVG):**
```
q0  ——|0⟩————————————————————
q1  ——|0⟩————————————————————
...
qn  ——|0⟩————————————————————  ← boundary line
x0  ——|0⟩————————————————————  (output register, initialized |1⟩ for x0)
x1  ——|0⟩————————————————————
...
```
- Horizontal lines = qubit wires (electric cyan)
- Register labels on left
- |0⟩ / |1⟩ ket notation in monospace

---

### Phase 2 – Hadamard Transform (Superposition)

**Algorithm logic:**
Apply H gate to every qubit in the input register.
Result: uniform superposition of all 2^q states.

**UI Elements:**
- Animate H gate boxes appearing on each qubit wire left→right, one at a time
- Each H gate is a yellow square with "H" label
- Below circuit: live-updating state vector display
  - Before: |0000...0⟩
  - After each H: state evolves, show amplitude = 1/√(2^k) after k gates
- Bar chart: probability amplitudes (all equal = flat line at 1/2^q)
- Equation display: H|0⟩ = (|0⟩ + |1⟩)/√2

**Recharts bar chart:**
- x-axis: basis states 0 to 2^q - 1
- y-axis: probability amplitude (0 to 1)
- Color: cyan bars
- Shows flat equal superposition after all H gates applied
- Note: for large q, only show sampled/binned view (group every 8 states)

---

### Phase 3 – Modular Exponentiation (Quantum Oracle)

**Algorithm logic:**
For each computational basis state |x⟩ in superposition:
  Apply |x⟩|0⟩ → |x⟩|a^x mod N⟩

This entangles the two registers.

**UI Elements:**

**3a. f(x) = a^x mod N table/graph (animated build)**
- Line chart (Recharts): x-axis = 0..2^q-1, y-axis = a^x mod N
- Values appear one by one (animated, speed controllable)
- Colors dots by their mod value (each unique mod value = unique color)
- This reveals the periodicity visually even before QFT

**3b. Circuit: Controlled-U gates**
- Add a large dashed box labeled "Uₐ" across all output register wires
- Show controlled connections from each input qubit to the Uₐ box
- Label the box: "a^x mod N"
- Simplified: show as a single oracle box (full decomposition is too complex for viz)

**3c. Entangled state display**
- After oracle: show a table of (input_state → output_value) pairs
  ```
  |0000⟩ → |a^0 mod N⟩ = |1⟩
  |0001⟩ → |a^1 mod N⟩ = |a mod N⟩
  |0010⟩ → |a^2 mod N⟩ = |a² mod N⟩
  ...
  ```
- Highlight repeating output values with matching colors
- Show "Period r appears to be around X" hint based on visual inspection

**3d. Period preview scatter plot**
- x: input register value
- y: output register value (a^x mod N)
- Color-code points sharing the same y-value
- The periodicity is visually obvious

---

### Phase 4 – Quantum Fourier Transform (QFT)

**Algorithm logic:**
Apply inverse QFT to the input register.
This transforms the periodic signal into frequency peaks at multiples of 2^q / r.

**UI Elements:**

**4a. Circuit diagram — QFT gates**
Animate the following gates appearing on the circuit:
- H gates on each qubit
- Controlled-R_k (phase rotation) gates between pairs of qubits
- SWAP gates at the end
- Each gate appears with a brief glow animation

Gate rendering spec:
```
H  → yellow square, label "H"
Rk → blue diamond, label "R₂", "R₃", etc.
●—● → controlled connection: filled dot on control, gate on target
×—× → SWAP: X symbols connected
```

**4b. Frequency domain bar chart (the key visualization)**
- Before QFT: show the time-domain signal (periodic spikes from mod exp)
- Animated transition: bars "transform" into frequency domain
- After QFT: probability concentrates at peaks at positions k·(2^q/r)
- x-axis: measurement outcome (0 to 2^q - 1)
- y-axis: probability |amplitude|²
- Highlight peaks with amber color and vertical dashed lines
- Label peaks: "k=1: pos=X", "k=2: pos=Y", etc.

**4c. Simulated QFT computation**
Implement a classical simulation of what QFT does to the periodic state:
```js
// Build the periodic state vector
const stateVector = new Array(2**q).fill(0)
for (let x = 0; x < 2**q; x++) {
  stateVector[x] = complexAmplitude(x, period, 2**q)
}
// Apply DFT (classical simulation of QFT)
const freqVector = dft(stateVector)
// Extract |amplitude|² for plotting
const probabilities = freqVector.map(c => c.re**2 + c.im**2)
```

Use the actual computed period r to generate the realistic frequency plot.

---

### Phase 5 – Measurement & Period Extraction

**Algorithm logic:**
1. Measure the input register → get value m (a multiple of 2^q / r approximately)
2. Use continued fractions algorithm to find r from m/2^q
3. Verify: a^r ≡ 1 (mod N)?

**UI Elements:**

**5a. Measurement animation**
- Animate a "collapse" of the superposition
- Bar chart collapses: all bars drop to zero except one (or a few peaks)
- Highlighted bar = measured value m
- Show: "Measured: m = X"

**5b. Continued fractions expansion**
Show the full algorithm step-by-step:
```
m/2^q = 0.XXXXX...

Step 1: a₀ = floor(2^q / m) = K
Step 2: remainder = ...
Step 3: convergents: p₀/q₀, p₁/q₁, p₂/q₂ ...
```
Render as an animated table where each row appears in sequence.
Each convergent q_i is a candidate period.

**5c. Period verification**
For each candidate r:
- Check: a^r mod N == 1?
- Show: computation `a^r mod N = X` (with highlighted result)
- Green ✓ if == 1, red ✗ if not
- First passing candidate = confirmed period r

**5d. Period visualization (final)**
Line chart: f(x) = a^x mod N with period r marked
- Vertical dashed lines every r steps
- Label: "Period r = X"
- Show that the function repeats exactly

---

### Phase 6 – Classical Post-Processing & Result

**Algorithm logic:**
```
r = confirmed period
if r is odd OR a^(r/2) ≡ -1 (mod N): FAIL, retry with new a
else:
  factor1 = gcd(a^(r/2) - 1, N)
  factor2 = gcd(a^(r/2) + 1, N)
```

**UI Elements:**

**6a. Step-by-step computation display**
Animated equation blocks appearing one at a time:
```
r = X (period confirmed)
r is even? ✓ YES
a^(r/2) mod N = ?  →  compute  →  Y
Y ≠ N-1? ✓ YES (not trivial)
gcd(Y - 1, N) = factor1
gcd(Y + 1, N) = factor2
```

**6b. GCD computation trace**
Show the Euclidean algorithm for each GCD calculation:
```
gcd(Y-1, N):
  N = q₀·(Y-1) + r₀
  Y-1 = q₁·r₀ + r₁
  ...
  → gcd = factor1
```

**6c. Result display**
Large centered reveal:
```
N = factor1 × factor2
15 = 3 × 5
```
With a satisfying animation (scale up + glow).

**6d. Verification**
Show: `factor1 × factor2 = N` ✓

**6e. Failure path**
If algorithm fails (r odd, trivial factor):
- Explain why it failed (r is odd / a^(r/2)+1 is multiple of N)
- Show "Restarting with new a = Y..."
- Auto-select new a and restart from Phase 2

---

## UI Layout & Navigation

### Top Bar
```
[⚛ SHOR'S LAB]    N=15  a=7    [◀ Prev]  Phase 3/6: Modular Exponentiation  [Next ▶]    [⏵ Auto] [Speed: ●●○]
```

### Main Layout (two-column)
```
┌─────────────────────────────┬──────────────────────────────┐
│  CIRCUIT DIAGRAM (SVG)      │  VISUALIZATION PANEL         │
│                             │  (Recharts: bar/line/scatter) │
│  q0 ——[H]——●————————————   │                              │
│  q1 ——[H]——┼——●—————————   │  [Active chart for phase]    │
│  q2 ——[H]——┼──┼──●──────   │                              │
│  ...                        │                              │
│  x0 ──────[Uₐ]────────     │                              │
│  x1 ──────────────────     │                              │
├─────────────────────────────┴──────────────────────────────┤
│  PHASE EXPLANATION PANEL                                   │
│  Step-by-step text + equations + current computation values│
└────────────────────────────────────────────────────────────┘
```

### Phase Stepper (bottom)
```
[●]──[●]──[○]──[○]──[○]──[○]──[○]
 0    1    2    3    4    5    6
Pre  Init  H   Uₐ  QFT  Meas  Post
```
Clicking any completed phase jumps back to it.

---

## Component Structure

```
<ShorsLab>                         // root, holds all state
  <TopBar />                       // N/a inputs, phase label, controls
  <PhaseProgressBar />             // 7-step visual stepper
  
  <MainPanel>
    <CircuitDiagram phase currentStep />   // SVG circuit, grows with each phase
    <VisualizationPanel phase data />      // swaps chart based on phase
  </MainPanel>
  
  <ExplanationPanel phase data />  // text + equations + computation trace

  // Per-phase visualization components (rendered inside VisualizationPanel):
  <GCDTrace />                     // Phase 0
  <QubitInitDiagram />             // Phase 1
  <SuperpositionBarChart />        // Phase 2
  <ModExpPlot />                   // Phase 3 (line + scatter)
  <QFTFrequencyChart />            // Phase 4
  <MeasurementCollapse />          // Phase 5a (animated bar collapse)
  <ContinuedFractionsTrace />      // Phase 5b
  <PeriodVerificationTable />      // Phase 5c
  <PeriodVisualization />          // Phase 5d
  <PostProcessingTrace />          // Phase 6
  <FactorResult />                 // Phase 6 result
</ShorsLab>
```

---

## Key Math Functions to Implement

```js
// Modular exponentiation (fast: square-and-multiply)
function modPow(base, exp, mod) {
  let result = 1n
  base = BigInt(base) % BigInt(mod)
  exp = BigInt(exp)
  mod = BigInt(mod)
  while (exp > 0n) {
    if (exp % 2n === 1n) result = (result * base) % mod
    exp = exp / 2n
    base = (base * base) % mod
  }
  return Number(result)
}

// GCD (Euclidean)
function gcd(a, b) {
  while (b) { [a, b] = [b, a % b] }
  return a
}

// Find period classically (for simulation — actual quantum would measure)
function findPeriod(a, N) {
  let x = 1
  for (let r = 1; r <= N; r++) {
    x = (x * a) % N
    if (x === 1) return r
  }
  return null
}

// Continued fractions to extract period from measured value
function continuedFractions(numerator, denominator, maxDenominator) {
  const convergents = []
  let [p0, p1] = [1, 0]
  let [q0, q1] = [0, 1]
  let [a, b] = [numerator, denominator]
  while (b > 0) {
    const quot = Math.floor(a / b)
    ;[a, b] = [b, a - quot * b]
    ;[p0, p1] = [p1, quot * p1 + p0]
    ;[q0, q1] = [q1, quot * q1 + q0]
    convergents.push({ p: p1, q: q1 })
    if (q1 > maxDenominator) break
  }
  return convergents  // q values are period candidates
}

// DFT for QFT simulation
function dft(signal) {
  const N = signal.length
  return signal.map((_, k) => {
    let re = 0, im = 0
    for (let n = 0; n < N; n++) {
      const angle = -2 * Math.PI * k * n / N
      re += signal[n] * Math.cos(angle)
      im += signal[n] * Math.sin(angle)
    }
    return { re: re / N, im: im / N }
  })
}

// Build periodic signal for QFT visualization
function buildPeriodicSignal(period, registerSize) {
  const size = 2 ** registerSize
  const signal = new Array(size).fill(0)
  for (let x = 0; x < size; x += period) {
    signal[x] = 1
  }
  return signal
}
```

---

## Simulation Strategy (Classical Simulation of Quantum Behavior)

Since real quantum computation is not available, simulate faithfully:

1. **State vector**: Represent as a JS array of complex amplitudes. For display only — limit
   simulation depth to q ≤ 8 (N ≤ 255 → q = 16 is still renderable for charts).

2. **Hadamard**: Set all 2^q amplitudes to 1/√(2^q). Show this as a flat bar chart.

3. **Modular exponentiation**: Compute the full table `{x → a^x mod N}` classically.
   Use this to build the entangled state probabilities for visualization.

4. **QFT**: Run classical DFT on the periodic signal to produce the frequency-domain
   probabilities. This is mathematically equivalent to what QFT does on the periodic state.

5. **Measurement**: Use weighted random selection from the QFT output probabilities to
   simulate a realistic (not always optimal) measurement outcome.

6. **Period extraction**: Use continued fractions on the measured value.

This approach gives authentic algorithmic behavior and realistic visualizations without
needing exponentially large state vectors.

---

## Performance Constraints

- Cap N at 999 (as specified). This means n = ceil(log2(999)) = 10, q = 20.
  - 2^20 = ~1M states — too large for full state vector.
  - Solution: for N > 127 (q > 14), use the **sampled/symbolic** approach:
    - Don't enumerate full state vector
    - Compute modular exponentiation table directly (only N entries needed)
    - Build a binned bar chart (group states by their mod value)
    - DFT on a period-sized signal (only r entries, not 2^q)
  - For N ≤ 63 (q ≤ 12), full state vector is fine (<4096 states).

---

## Animation System

Use a `useEffect` + `setInterval` pattern for animated phases:

```js
useEffect(() => {
  if (!isRunning) return
  const interval = setInterval(() => {
    dispatch({ type: 'ADVANCE_STEP' })
  }, 500 / speed)
  return () => clearInterval(interval)
}, [isRunning, speed, currentPhase])
```

Each phase has a `maxStep` count. When `step === maxStep`, the phase is complete and
the "Next Phase" button activates.

---

## Circuit Diagram SVG Spec

Render as a scrollable SVG inside a fixed-height container.

```
Constants:
  WIRE_HEIGHT = 44px      // vertical spacing between qubits
  WIRE_START_X = 120px    // space for qubit labels
  GATE_WIDTH = 36px
  GATE_HEIGHT = 30px
  PHASE_GAP = 60px        // horizontal space between phases

Wire rendering:
  <line x1={WIRE_START_X} y1={y} x2={totalWidth} y2={y} stroke="#00f5ff" strokeWidth="1.5"/>

Gate rendering (H gate):
  <rect x={gx - 18} y={gy - 15} width={36} height={30} fill="#1a1a2e" stroke="#ffb700" rx="4"/>
  <text x={gx} y={gy + 5} textAnchor="middle" fill="#ffb700" fontFamily="monospace">H</text>

Controlled gate:
  <circle cx={controlX} cy={controlY} r="5" fill="#00f5ff"/>
  <line x1={controlX} y1={controlY} x2={targetX} y2={targetY} stroke="#00f5ff" strokeWidth="1.5"/>
  [gate box at targetX, targetY]

Measurement gate:
  <rect ... fill="#1a1a2e" stroke="#ff6b6b"/>
  // meter arc inside
  <path d="M x-10,y+10 Q x,y-5 x+10,y+10" fill="none" stroke="#ff6b6b"/>
  <line x1={x} y1={y+10} x2={x+8} y2={y} stroke="#ff6b6b"/>
```

---

## Color System (CSS Variables)

```css
--bg-primary: #050a14
--bg-surface: #0d1b2a
--bg-elevated: #1a2744
--accent-cyan: #00f5ff
--accent-amber: #ffb700
--accent-red: #ff4757
--accent-green: #2ed573
--text-primary: #e8f4f8
--text-muted: #7a9bb5
--wire-color: #00f5ff
--gate-h: #ffb700        // Hadamard
--gate-phase: #7b68ee    // Phase rotation
--gate-swap: #2ed573     // SWAP
--gate-measure: #ff4757  // Measurement
--gate-oracle: #ff6b35   // Uₐ oracle
```

---

## Preset Examples

Provide 4 clickable presets to help users start:

| Preset | N | a | Notes |
|---|---|---|---|
| Classic 15 | 15 | 7 | Textbook example, r=4 |
| Small 21 | 21 | 4 | r=3 |
| Medium 35 | 35 | 6 | r=6 |
| Larger 143 | 143 | 2 | r=60, tests sampling |

---

## Deliverable

A single `shors_lab.jsx` file, self-contained, no external fetches.

Imports allowed:
```js
import { useState, useEffect, useRef, useCallback } from "react"
import {
  BarChart, Bar, LineChart, Line, ScatterChart, Scatter,
  XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine, Cell
} from "recharts"
```

Estimated line count: ~1800–2200 lines.
All logic, state, math, circuit SVG, and charts in one file.
