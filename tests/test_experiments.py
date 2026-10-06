import pytest
from app.main import app
from httpx import ASGITransport, AsyncClient


@pytest.mark.asyncio
async def test_selected_kem_experiment_only_measures_requested_algorithms():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(
            "/api/v1/experiments/run",
            json={"family": "kem", "algorithms": ["ML-KEM-512", "ML-KEM-1024"], "iterations": 2},
        )
    assert response.status_code == 200
    data = response.json()
    assert [row["algorithm"] for row in data["results"]] == ["ML-KEM-512", "ML-KEM-1024"]
    assert data["results"][0]["public_key_bytes"] == 800
    assert data["results"][1]["output_bytes"] == 1568
    assert all(row["correctness"] for row in data["results"])
    assert all("secret_key" not in row and "public_key" not in row for row in data["results"])
    assert data["environment"]["memory_measured"] is False
    assert data["warmup_iterations"] == 1


@pytest.mark.asyncio
async def test_warmup_time_is_excluded_from_average(monkeypatch):
    from app.routers import experiments

    original = experiments.send_request
    calls = 0

    async def timed_request(payload):
        nonlocal calls
        result = await original(payload)
        result["execution_time_us"] = 900 if calls < 3 else 10
        calls += 1
        return result

    monkeypatch.setattr(experiments, "send_request", timed_request)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(
            "/api/v1/experiments/run",
            json={"family": "kem", "algorithms": ["ML-KEM-768"], "iterations": 2},
        )
    assert response.status_code == 200
    assert calls == 9
    row = response.json()["results"][0]
    assert row["keygen_us"] == row["operation_us"] == row["recovery_us"] == 10


@pytest.mark.asyncio
async def test_signature_experiment_contains_verified_metrics_and_no_payloads():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(
            "/api/v1/experiments/run",
            json={"family": "signature", "algorithms": ["ML-DSA-65"], "iterations": 2},
        )
    assert response.status_code == 200
    data = response.json()
    row = data["results"][0]
    assert row["public_key_bytes"] == 1952
    assert row["secret_key_bytes"] == 4032
    assert row["output_bytes"] == 3309
    assert row["correctness"] is True
    assert "signature" not in row and "message_b64" not in row


@pytest.mark.asyncio
@pytest.mark.parametrize(
    "payload",
    [
        {"family": "kem", "algorithms": []},
        {"family": "kem", "algorithms": ["ML-DSA-65"]},
        {"family": "signature", "algorithms": ["ML-KEM-768"]},
        {"family": "kem", "algorithms": ["ML-KEM-768", "ML-KEM-768"]},
        {"family": "kem", "algorithms": ["Classic McEliece"]},
        {"family": "kem", "algorithms": ["ML-KEM-768"], "iterations": 0},
        {"family": "kem", "algorithms": ["ML-KEM-768"], "iterations": 1001},
        {"family": "kem", "algorithms": ["ML-KEM-768"], "profile": "memory"},
    ],
)
async def test_experiment_rejects_invalid_selection(payload):
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post("/api/v1/experiments/run", json=payload)
    assert response.status_code == 422


@pytest.mark.asyncio
async def test_signature_correctness_failure_is_not_reported_as_success(monkeypatch):
    from app.routers import experiments

    original = experiments.send_request

    async def fail_verify(payload):
        result = await original(payload)
        if payload["op"] == "verify":
            result["valid"] = False
        return result

    monkeypatch.setattr(experiments, "send_request", fail_verify)
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.post(
            "/api/v1/experiments/run",
            json={"family": "signature", "algorithms": ["ML-DSA-65"], "iterations": 1},
        )
    assert response.status_code == 502
