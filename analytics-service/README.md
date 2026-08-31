# PDC Analytics Service

Private FastAPI service used by the PDC Analyzer page.

## Local run

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8081
```

The API exposes:

- `GET /health`
- `POST /datasets/preview`
- `POST /analysis/descriptive`
- `POST /models/train`

## Cloud Run

Build this directory as a separate Cloud Run service named `pdc-analytics`.
Keep the service private, grant the Next.js Cloud Run service account the
`Cloud Run Invoker` role, and set `ANALYTICS_SERVICE_URL` on the Next.js service
to the private service URL.
