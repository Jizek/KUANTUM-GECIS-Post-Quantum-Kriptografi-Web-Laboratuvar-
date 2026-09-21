import base64
import os

import pytest
from app.main import app
from app.mock_engine import (
    MLKEM768_CT_BYTES,
    MLKEM768_PK_BYTES,
    MLKEM768_SK_BYTES,
    MLKEM768_SS_BYTES,
)
from httpx import ASGITransport, AsyncClient

os.environ["USE_MOCK_ENGINE"] = "true"


@pytest.fixture
async def client():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac


@pytest.mark.asyncio
async def test_keypair(client: AsyncClient):
    resp = await client.post("/api/v1/kem/keypair")
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert data["algorithm"] == "ML-KEM-768"
    pk_bytes = base64.b64decode(data["public_key"])
    sk_bytes = base64.b64decode(data["secret_key"])
    assert len(pk_bytes) == MLKEM768_PK_BYTES
    assert len(sk_bytes) == MLKEM768_SK_BYTES
    assert isinstance(data["execution_time_us"], float)


@pytest.mark.asyncio
async def test_encapsulate(client: AsyncClient):
    kp = await client.post("/api/v1/kem/keypair")
    pk = kp.json()["public_key"]

    resp = await client.post("/api/v1/kem/encapsulate", json={"public_key": pk})
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    ct_bytes = base64.b64decode(data["ciphertext"])
    ss_bytes = base64.b64decode(data["shared_secret"])
    assert len(ct_bytes) == MLKEM768_CT_BYTES
    assert len(ss_bytes) == MLKEM768_SS_BYTES


@pytest.mark.asyncio
async def test_decapsulate(client: AsyncClient):
    kp = await client.post("/api/v1/kem/keypair")
    kp_data = kp.json()

    enc = await client.post("/api/v1/kem/encapsulate", json={"public_key": kp_data["public_key"]})
    enc_data = enc.json()

    resp = await client.post(
        "/api/v1/kem/decapsulate",
        json={
            "ciphertext": enc_data["ciphertext"],
            "secret_key": kp_data["secret_key"],
        },
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    ss_bytes = base64.b64decode(data["shared_secret"])
    assert len(ss_bytes) == MLKEM768_SS_BYTES
    enc_ss_bytes = base64.b64decode(enc_data["shared_secret"])
    assert ss_bytes == enc_ss_bytes


@pytest.mark.asyncio
async def test_encapsulate_invalid_base64(client: AsyncClient):
    resp = await client.post("/api/v1/kem/encapsulate", json={"public_key": "not-valid-base64!!!"})
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_benchmark(client: AsyncClient):
    resp = await client.post("/api/v1/benchmark/run", json={"iterations": 5})
    assert resp.status_code == 200
    data = resp.json()
    assert data["iterations"] == 5
    assert len(data["results"]) == 2
    algorithms = {r["algorithm"] for r in data["results"]}
    assert algorithms == {"RSA-2048", "ML-KEM-768"}
    for r in data["results"]:
        assert r["keygen_us"] > 0
        assert r["encrypt_or_encap_us"] > 0
        assert r["decrypt_or_decap_us"] > 0
        assert r["total_us"] > 0
        assert r["public_key_bytes"] > 0
        assert r["ciphertext_bytes"] > 0
        assert r["secret_or_shared_bytes"] > 0


@pytest.mark.asyncio
async def test_benchmark_default_iterations(client: AsyncClient):
    resp = await client.post("/api/v1/benchmark/run", json={})
    assert resp.status_code == 200
    assert resp.json()["iterations"] == 100


@pytest.mark.asyncio
async def test_dashboard_loads(client: AsyncClient):
    resp = await client.get("/")
    assert resp.status_code == 200
    assert "PQC Benchmark Lab" in resp.text


@pytest.mark.asyncio
async def test_mock_engine_keypair():
    from app.mock_engine import handle_request

    result = handle_request({"op": "keypair", "algorithm": "ML-KEM-768"})
    assert result["status"] == "ok"
    assert len(base64.b64decode(result["public_key"])) == MLKEM768_PK_BYTES
    assert len(base64.b64decode(result["secret_key"])) == MLKEM768_SK_BYTES


@pytest.mark.asyncio
async def test_mock_engine_unsupported_algorithm():
    from app.mock_engine import handle_request

    result = handle_request({"op": "keypair", "algorithm": "INVALID"})
    assert result["status"] == "error"
    assert "unsupported" in result["error_message"]


@pytest.mark.asyncio
async def test_mock_engine_unknown_op():
    from app.mock_engine import handle_request

    result = handle_request({"op": "invalid_op", "algorithm": "ML-KEM-768"})
    assert result["status"] == "error"
    assert "unknown" in result["error_message"]
