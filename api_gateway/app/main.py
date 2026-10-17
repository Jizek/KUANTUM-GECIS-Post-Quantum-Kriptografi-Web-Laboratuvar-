from pathlib import Path

from app.routers import benchmark, dsa, experiments, hybrid, kem
from app.uds_client import UDSConnectionRefusedError, UDSError, UDSTimeoutError
from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

BASE_DIR = Path(__file__).resolve().parent.parent

app = FastAPI(
    title="PQC Benchmark Lab",
    version="1.0.0",
)

app.mount("/static", StaticFiles(directory=str(BASE_DIR / "static")), name="static")

templates = Jinja2Templates(directory=str(BASE_DIR / "templates"))
templates.env.auto_reload = True

app.include_router(kem.router)
app.include_router(benchmark.router)
app.include_router(hybrid.router)
app.include_router(dsa.router)
app.include_router(experiments.router)


@app.exception_handler(UDSTimeoutError)
async def uds_timeout_handler(_request: Request, exc: UDSTimeoutError) -> JSONResponse:
    return JSONResponse(status_code=504, content={"detail": str(exc)})


@app.exception_handler(UDSConnectionRefusedError)
async def uds_conn_refused_handler(_request: Request, exc: UDSConnectionRefusedError) -> JSONResponse:
    return JSONResponse(status_code=502, content={"detail": str(exc)})


@app.exception_handler(UDSError)
async def uds_error_handler(_request: Request, exc: UDSError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.get("/", response_class=HTMLResponse)
async def dashboard(request: Request) -> HTMLResponse:
    return templates.TemplateResponse(request=request, name="index.html")
