[Türkçe](README.md) | English

<p align="center">
  <img src="api_gateway/static/img/logo-mark.png" width="96" alt="KUANTUM GEÇİŞ logo">
  <br>
  <strong>KUANTUM GEÇİŞ</strong>
  <br>
  Post-quantum cryptography web laboratory
  <br><br>
  <a href="https://github.com/yigitctr/KUANTUM-GECIS-Post-Quantum-Kriptografi-Web-Laboratuvar-/actions/workflows/ci.yml">
    <img src="https://github.com/yigitctr/KUANTUM-GECIS-Post-Quantum-Kriptografi-Web-Laboratuvar-/actions/workflows/ci.yml/badge.svg" alt="CI status">
  </a>
</p>

---

**This project is a research and benchmarking tool; it is not designed for production cryptography.**

---

## Contents

- [What it is](#what-it-is)
- [Screenshots](#screenshots)
- [Features](#features)
- [Supported algorithms](#supported-algorithms)
- [Quick start with Docker](#quick-start-with-docker)
- [How to use it](#how-to-use-it)
- [Architecture](#architecture)
- [Project structure](#project-structure)
- [Local development without Docker](#local-development-without-docker)
- [API overview](#api-overview)
- [Measurement notes](#measurement-notes)
- [Tests and CI](#tests-and-ci)
- [Limitations](#limitations)
- [Team and roles](#team-and-roles)
- [Acknowledgements and references](#acknowledgements-and-references)

## What it is

KUANTUM GEÇİŞ is a web laboratory that reproducibly compares NIST-standardised post-quantum cryptography algorithms — ML-KEM and ML-DSA — against RSA-2048 across key size, ciphertext size, signature size and operation time. Measurements run either on a real C engine (liboqs) compiled inside a Docker container, or on a mock engine selected by configuration for development purposes. Experiment results are stored in the browser`s `localStorage`; no data is persisted on the server.

## Screenshots

No screenshots are included in this repository.

## Features

- KEM family: key pair generation, encapsulation and decapsulation for ML-KEM-512, ML-KEM-768 and ML-KEM-1024.
- Signature family: key pair generation, message signing and signature verification for ML-DSA-65.
- Hybrid flow: AES-256-GCM encryption and decryption using the shared secret derived from an ML-KEM-768 key agreement as the AES key.
- Benchmark: end-to-end API latency comparison between RSA-2048 (Python `cryptography` library, `time.perf_counter_ns`) and ML-KEM-512, ML-KEM-768 and ML-KEM-1024.
- Experiment module: multi-algorithm experiments with configurable iteration count and runtime profile for ML-KEM and ML-DSA-65, result comparison and history filtering.
- Reporting: export completed experiments as JSON or CSV, print view.
- Turkish and English language support.
- Engine status badge: shows a green "Real engine · liboqs" or yellow "Mock mode" badge in the top-right header.

## Supported algorithms

| Algorithm | Standard | NIST security level | Status | Available operations |
| :--- | :--- | :--- | :--- | :--- |
| ML-KEM-512 | FIPS 203 | Level 1 | Supported | Benchmark and experiment module |
| ML-KEM-768 | FIPS 203 | Level 3 | Supported | Benchmark, experiment module, KEM lab, hybrid encryption |
| ML-KEM-1024 | FIPS 203 | Level 5 | Supported | Benchmark and experiment module |
| ML-DSA-65 | FIPS 204 | Level 3 | Supported | Experiment module and DSA lab |
| AES-256-GCM | SP 800-38D | 256-bit | Supported | Hybrid encryption flow (not a standalone endpoint) |
| RSA-2048 | PKCS#1 v2.2 | 112-bit equivalent | Supported | Benchmark comparison only |
| Classic McEliece | — | — | Unsupported | Not supported in this version |
| SLH-DSA | — | — | Unsupported | Not supported in this version |
| ML-DSA-44 / ML-DSA-87 | FIPS 204 | Level 2 / 5 | Unsupported | Not supported in this version |
| Falcon | — | — | Unsupported | Not supported in this version |

The `/api/v1/kem` endpoints (`/keypair`, `/encapsulate`, `/decapsulate`) work only with ML-KEM-768. ML-KEM-512 and ML-KEM-1024 are available only through `/api/v1/benchmark/run` and `/api/v1/experiments/run`.

## Quick start with Docker

If the repository is not yet public, cloning requires credentials:

```bash
git clone https://github.com/yigitctr/KUANTUM-GECIS-Post-Quantum-Kriptografi-Web-Laboratuvar-.git
cd KUANTUM-GECIS-Post-Quantum-Kriptografi-Web-Laboratuvar-
```

Build the project and start it in the background:

```bash
docker compose up --build -d
```

or with older Compose versions:

```bash
docker-compose up --build -d
```

The first build clones and compiles liboqs from source, which can take several minutes. Once the service is ready, open the following address in a browser:

```text
http://localhost:8000
```

When the page loads, a green "Real engine · liboqs" badge appears in the top-right header. This confirms that the `/tmp/pqc_engine.sock` socket is connected to the compiled C engine. `docker-compose.yml` explicitly sets `USE_MOCK_ENGINE=false` and `SOCKET_PATH=/tmp/pqc_engine.sock`.

To stop the service:

```bash
docker compose down
```

## How to use it

1. Open `http://localhost:8000` in a browser.
2. Click the **New Experiment** tab in the left sidebar.
3. Select an algorithm family (Key encapsulation (KEM) or Digital signature) and the algorithms you want to compare.
4. Enter an iteration count (10 is recommended for the first run) and choose a runtime profile.
5. Click **START EXPERIMENT**; when the experiment completes you are taken to the **Comparisons** screen automatically.
6. In the **Experiment History** tab you can browse previous experiments, search and apply filters.
7. In the **Reports** tab, select a completed experiment to download it as JSON or CSV.
8. In the **Key Encapsulation** tab you can step through ML-KEM-768 key pair generation, encapsulation and decapsulation interactively.
9. In the **Hybrid Encryption** tab you can run the end-to-end ML-KEM-768 + AES-256-GCM hybrid flow.
10. In the **ML-DSA-65 Signature** tab you can generate a key pair, sign a message and verify the signature.

## Architecture

```mermaid
flowchart LR
    subgraph Client["Client"]
        Browser["Web Browser (SPA: JS / CSS / HTML)"]
    end

    subgraph Container["Single Docker Container"]
        Gateway["FastAPI API Gateway (Python 3.12 / Uvicorn)"]
        Socket[("Unix Domain Socket\n/tmp/pqc_engine.sock")]
        Engine["C Crypto Engine (crypto_engine)"]
        LibOQS["liboqs"]
        OpenSSL["OpenSSL (EVP AES-256-GCM)"]
    end

    Browser -- "HTTP / REST (JSON)" --> Gateway
    Gateway -- "Newline-delimited JSON (Base64)" --> Socket
    Socket --> Engine
    Engine --> LibOQS
    Engine --> OpenSSL
```

The system runs inside a single Docker container. The FastAPI-based API Gateway serves the web interface and validates requests. Communication between the Gateway and the local C crypto engine uses newline-delimited (`\n`) JSON messages over a Unix Domain Socket at `/tmp/pqc_engine.sock`. Cryptographic keys, ciphertexts and signatures are transmitted over the socket in Base64 format.

`USE_MOCK_ENGINE` defaults to `true` in `config.py`. `docker-compose.yml` overrides this to `false` so the container always uses the real C engine. To select the mock engine the variable must be set to `true`; `uds_client.py` does not implement any automatic fallback. Because `asyncio.open_unix_connection` is not available on Windows, the real engine only works on Linux or in Docker.

## Project structure

```text
.
├── .github/
│   └── workflows/
│       └── ci.yml               GitHub Actions CI workflow (lint and test)
├── api_gateway/
│   ├── app/
│   │   ├── routers/
│   │   │   ├── benchmark.py     RSA-2048 and ML-KEM benchmark endpoint
│   │   │   ├── dsa.py           ML-DSA-65 signature endpoints
│   │   │   ├── experiments.py   Multi-algorithm experiment endpoint and environment info
│   │   │   ├── hybrid.py        ML-KEM-768 + AES-256-GCM hybrid encryption endpoints
│   │   │   └── kem.py           ML-KEM-768 key pair, encapsulation and decapsulation
│   │   ├── config.py            Pydantic settings class (USE_MOCK_ENGINE, SOCKET_PATH)
│   │   ├── main.py              FastAPI application entry point and exception handlers
│   │   ├── mock_engine.py       Python-based simulation engine for development and testing
│   │   ├── schemas.py           Pydantic request and response models
│   │   └── uds_client.py        Async Unix Domain Socket client
│   ├── static/
│   │   ├── css/theme.css        Interface theme styles
│   │   ├── img/                 Logo images
│   │   └── js/
│   │       ├── dashboard.js     KEM, DSA, hybrid and benchmark lab logic
│   │       ├── i18n.js          Turkish and English language dictionaries and switcher
│   │       └── laboratory.js    Experiment, comparison, history and report logic
│   ├── templates/
│   │   └── index.html           Jinja2 single-page application template
│   └── requirements.txt         Python package dependencies
├── contracts/
│   └── socket_contract.json     Socket protocol contract between the gateway and the C engine
├── crypto_engine/
│   ├── CMakeLists.txt           CMake build and CTest target definitions
│   ├── include/                 C header files (server.h, pqc_kem.h, pqc_signature.h, aes_gcm.h)
│   ├── src/                     C source files (main, server, pqc_kem, pqc_signature, aes_gcm)
│   └── tests/                   C unit test files (mlkem, mldsa, aes_gcm roundtrip)
├── docs/
│   ├── ARAYUZ_TEMA_UYARLAMASI.md    Interface theme notes (Turkish)
│   ├── SUNUM_HAZIRLIGI.md           Presentation preparation notes (Turkish)
│   └── TEKNIK_DEGERLENDIRME_RAPORU.md  Technical evaluation report (Turkish)
├── tests/                       Pytest API and integration tests
├── Dockerfile                   Three-stage Docker file (liboqs, C engine, Python runtime)
├── docker-compose.yml           Single-service container configuration
├── entrypoint.sh                Container startup script (crypto_engine and uvicorn)
└── pyproject.toml               Python project metadata, Ruff and Pytest configuration
```

## Local development without Docker

Install the Python dependencies:

```bash
pip install -r api_gateway/requirements.txt
```

Start the application from inside the `api_gateway` directory:

```bash
cd api_gateway
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

This command reads `USE_MOCK_ENGINE` from the environment; if no value is set, the default in `config.py` is `true`, so the application runs in mock engine mode. A yellow "Mock mode" badge appears in the interface and operations are handled by the Python simulation.

`asyncio.open_unix_connection` is not available on Windows, so the real engine only works on Linux or in Docker. For local development on Windows, `USE_MOCK_ENGINE` must be `true`.

## API overview

| Method | Path | Purpose |
| :--- | :--- | :--- |
| GET | `/` | Web laboratory interface |
| POST | `/api/v1/kem/keypair` | ML-KEM-768 key pair generation |
| POST | `/api/v1/kem/encapsulate` | ML-KEM-768 encapsulation |
| POST | `/api/v1/kem/decapsulate` | ML-KEM-768 decapsulation |
| POST | `/api/v1/dsa/keypair` | ML-DSA-65 signing key pair generation |
| POST | `/api/v1/dsa/sign` | ML-DSA-65 message signing |
| POST | `/api/v1/dsa/verify` | ML-DSA-65 signature verification |
| POST | `/api/v1/hybrid/encrypt` | ML-KEM-768 + AES-256-GCM hybrid encryption |
| POST | `/api/v1/hybrid/decrypt` | ML-KEM-768 + AES-256-GCM hybrid decryption |
| POST | `/api/v1/benchmark/run` | RSA-2048 and ML-KEM (512, 768, 1024) benchmark |
| GET | `/api/v1/experiments/environment` | Engine mode, platform and architecture info |
| POST | `/api/v1/experiments/run` | Multi-algorithm experiment run |

For interactive schema documentation visit `/docs` (Swagger UI) or `/redoc` (ReDoc).

## Measurement notes

**Two different measurement methods are used; their numbers must not be compared with each other.**

| | `/api/v1/benchmark/run` | `/api/v1/experiments/run` |
| :--- | :--- | :--- |
| Clock | `time.perf_counter_ns` (Python side) | `execution_time_us` returned by the C engine |
| Scope | End-to-end API latency including Python code, socket, JSON and Base64 overhead | C engine internal execution time only; JSON serialisation, Base64 encoding and socket transfer are excluded |
| RSA measurement | Python `cryptography` library | Not available |
| Warm-up | None | One warm-up round per algorithm; that round is excluded from the average |
| Repetitions | User-supplied `iterations` value | User-supplied `iterations` value (1–1000) |

All times are in microseconds (µs). Results produced while mock mode is active are for simulation purposes only and must not be used as performance data. Experiment records live in the browser`s `localStorage`; no data is stored on the server. Memory consumption and network traffic overhead are not measured in this version.

## Tests and CI

### Python tests

```bash
pytest tests/ -v
```

Code style and formatting checks:

```bash
ruff check api_gateway/ tests/
ruff format --check api_gateway/ tests/
```

### C engine tests

The following steps require a Linux environment with liboqs, libcjson and OpenSSL installed:

```bash
cmake -S crypto_engine -B crypto_engine/build -DCMAKE_BUILD_TYPE=Release
cmake --build crypto_engine/build
ctest --test-dir crypto_engine/build --output-on-failure
```

These commands run the `mlkem_roundtrip`, `aes_gcm_roundtrip` and `mldsa_roundtrip` test targets. The same steps are executed in the `engine-builder` stage of the `Dockerfile`.

### Skipped tests

- `tests/test_real_engine.py`: contains real-engine integration tests that require `RUN_REAL_ENGINE_TESTS=true` and an accessible `PQC_API_URL`. The tests are skipped when that variable is not set.
- `tests/test_mldsa_uds.py`: contains a UDS integration test that requires `RUN_REAL_UDS_TESTS=true` and a directly accessible `/tmp/pqc_engine.sock`. The test is skipped when that variable is not set. Because it uses a Unix Domain Socket it only runs on Linux.

### GitHub Actions CI

The workflow in `.github/workflows/ci.yml` is triggered automatically on `ubuntu-latest` for pushes and pull requests to the `main` and `dev` branches:

- `lint` job: installs Python 3.12 and the project dependencies, then runs `ruff check api_gateway/ tests/` and `ruff format --check api_gateway/ tests/`.
- `test` job (runs after lint): sets `USE_MOCK_ENGINE=true` and runs `pytest tests/ -v --tb=short`.

## Limitations

- Performance measurements depend on the processor architecture, clock speed and momentary background load of the host machine.
- The container virtualisation layer and OS socket queue latency are included in `/api/v1/benchmark/run` measurements.
- At `/api/v1/experiments/run`, C engine internal `execution_time_us` values are used; JSON serialisation and Base64 encoding costs are excluded.
- Memory consumption and real network traffic are not measured in this version.
- The KEM lab (`/api/v1/kem`) works only with ML-KEM-768; ML-KEM-512 and ML-KEM-1024 are not accessible through those endpoints.

## Team and roles

- API Gateway, web interface, experiment logging system and CI/CD integration.
- C crypto engine, liboqs integration, OpenSSL AES-GCM implementation and Docker infrastructure.

## Acknowledgements and references

- [Open Quantum Safe — liboqs](https://github.com/open-quantum-safe/liboqs): open-source quantum-resistant algorithm implementations.
- NIST FIPS 203 (ML-KEM): Module-Lattice-Based Key-Encapsulation Mechanism Standard.
- NIST FIPS 204 (ML-DSA): Module-Lattice-Based Digital Signature Standard.
