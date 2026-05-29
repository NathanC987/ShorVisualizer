# Backend scaffold for Qiskit integration

This folder contains a minimal FastAPI scaffold showing where qiskit-based rendering
and simulation endpoints can live. It's optional — the frontend works fully in-browser
without it.

To run (requires Python and qiskit installed):

```bash
python -m venv .venv
source .venv/bin/activate   # or .\.venv\Scripts\activate on Windows
pip install -r requirements.txt
uvicorn server:app --reload --port 8000
```

Endpoints:
- `POST /render_circuit` — returns SVG rendering of a Qiskit circuit (scaffolded).
- `POST /simulate_step` — returns a probability vector for a requested step (scaffolded).
