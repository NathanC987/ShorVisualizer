from __future__ import annotations

import io

import numpy as np
from fastapi import FastAPI, HTTPException
from fastapi.responses import Response
from pydantic import BaseModel

try:
    from qiskit import QuantumCircuit
    from qiskit.circuit import Instruction
    from qiskit.quantum_info import Statevector
    from qiskit.visualization import circuit_drawer
except Exception:  # pragma: no cover - optional dependency
    QuantumCircuit = None
    Instruction = None
    Statevector = None
    circuit_drawer = None


app = FastAPI()


class CircuitRequest(BaseModel):
    N: int
    a: int
    qBits: int
    nBits: int
    stepIndex: int | None = None


def build_shor_circuit(N: int, a: int, qBits: int, nBits: int):
    if QuantumCircuit is None:
        raise RuntimeError('Qiskit is not available in the runtime')

    total_qubits = qBits + nBits
    qc = QuantumCircuit(total_qubits, qBits)

    for i in range(qBits):
        qc.h(i)

    oracle = Instruction(name=f'U_{a}', num_qubits=total_qubits, num_clbits=0, params=[])
    qc.append(oracle, list(range(total_qubits)))

    for target in range(qBits):
        qc.h(target)
        for control in range(target + 1, min(qBits, target + 4)):
            qc.cp(np.pi / (2 ** (control - target)), control, target)

    for i in range(qBits):
        qc.measure(i, i)

    return qc


@app.post('/render_circuit')
def render_circuit(req: CircuitRequest):
    try:
        qc = build_shor_circuit(req.N, req.a, req.qBits, req.nBits)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc

    try:
        fig = circuit_drawer(qc, output='mpl')
        buf = io.BytesIO()
        fig.savefig(buf, format='svg', bbox_inches='tight')
        buf.seek(0)
        return Response(content=buf.getvalue(), media_type='image/svg+xml')
    except Exception:
        text = str(qc.draw(output='text'))
        svg = (
            '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="240">'
            '<rect width="100%" height="100%" fill="#07101c"/>'
            f'<text x="16" y="32" fill="#00f5ff" font-family="monospace" '
            f'font-size="14">{text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")}</text>'
            '</svg>'
        )
        return Response(content=svg, media_type='image/svg+xml')


@app.post('/simulate_step')
def simulate_step(req: CircuitRequest):
    if Statevector is None:
        raise HTTPException(status_code=500, detail='Qiskit is not installed in this environment')

    try:
        qc = build_shor_circuit(req.N, req.a, req.qBits, req.nBits)
        statevector = Statevector.from_instruction(qc)
        probs_dict = statevector.probabilities_dict()

        size = 1 << req.qBits
        probs = [0.0] * size
        for bitstring, probability in probs_dict.items():
            input_bits = bitstring[:req.qBits]
            index = int(input_bits[::-1], 2) if input_bits else 0
            probs[index] += float(probability)

        return {'probs': probs}
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
from fastapi import FastAPI
from fastapi.responses import Response
from pydantic import BaseModel
import numpy as np

app = FastAPI()

class CircuitRequest(BaseModel):
    N: int
    a: int
    qBits: int
    nBits: int

@app.post('/render_circuit')
def render_circuit(req: CircuitRequest):
    # This endpoint is a scaffold. In a deployed setup we would build a Qiskit
    # QuantumCircuit and return its SVG rendering here. For now return placeholder.
    svg = f'<svg width="400" height="80" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="#07101c"/><text x="20" y="40" fill="#00f5ff">Qiskit circuit for N={req.N}, a={req.a}</text></svg>'
    return Response(content=svg, media_type='image/svg+xml')

@app.post('/simulate_step')
def simulate_step(req: CircuitRequest):
    # Scaffold: return a dummy probability distribution for a small circuit
    size = 1 << req.qBits
    probs = np.zeros(size).tolist()
    probs[0] = 1.0
    return { 'probs': probs }
