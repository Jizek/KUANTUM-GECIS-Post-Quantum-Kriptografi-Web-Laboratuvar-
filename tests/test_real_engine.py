import base64
import os

import pytest
from httpx import AsyncClient

RUN_REAL_ENGINE_TESTS = os.getenv("RUN_REAL_ENGINE_TESTS", "false").lower() == "true"
PQC_API_URL = os.getenv("PQC_API_URL", "http://localhost:8000")


@pytest.mark.skipif(not RUN_REAL_ENGINE_TESTS, reason="real engine integration test is disabled")
@pytest.mark.asyncio
async def test_real_mlkem_roundtrip():
    async with AsyncClient(base_url=PQC_API_URL, timeout=10.0) as client:
        keypair_response = await client.post("/api/v1/kem/keypair")
        assert keypair_response.status_code == 200
        keypair = keypair_response.json()

        encapsulate_response = await client.post(
            "/api/v1/kem/encapsulate",
            json={"public_key": keypair["public_key"]},
        )
        assert encapsulate_response.status_code == 200
        encapsulated = encapsulate_response.json()

        decapsulate_response = await client.post(
            "/api/v1/kem/decapsulate",
            json={
                "ciphertext": encapsulated["ciphertext"],
                "secret_key": keypair["secret_key"],
            },
        )
        assert decapsulate_response.status_code == 200
        decapsulated = decapsulate_response.json()

    assert encapsulated["shared_secret"] == decapsulated["shared_secret"]

    public_key = base64.b64decode(keypair["public_key"], validate=True)
    secret_key = base64.b64decode(keypair["secret_key"], validate=True)
    ciphertext = base64.b64decode(encapsulated["ciphertext"], validate=True)
    shared_secret = base64.b64decode(encapsulated["shared_secret"], validate=True)

    assert len(public_key) == 1184
    assert len(secret_key) == 2400
    assert len(ciphertext) == 1088
    assert len(shared_secret) == 32


@pytest.mark.skipif(not RUN_REAL_ENGINE_TESTS, reason="real engine integration test is disabled")
@pytest.mark.asyncio
async def test_real_api_rejects_invalid_public_key_base64():
    async with AsyncClient(base_url=PQC_API_URL, timeout=10.0) as client:
        invalid_response = await client.post(
            "/api/v1/kem/encapsulate",
            json={"public_key": "not-valid-base64!!!"},
        )
        health_response = await client.post("/api/v1/kem/keypair")

    assert invalid_response.status_code == 422
    assert "invalid base64" in invalid_response.json()["detail"][0]["msg"].lower()
    assert health_response.status_code == 200


@pytest.mark.skipif(not RUN_REAL_ENGINE_TESTS, reason="real engine integration test is disabled")
@pytest.mark.asyncio
async def test_real_engine_rejects_wrong_public_key_size():
    wrong_size_public_key = base64.b64encode(b"wrong-size-public-key").decode()

    async with AsyncClient(base_url=PQC_API_URL, timeout=10.0) as client:
        invalid_response = await client.post(
            "/api/v1/kem/encapsulate",
            json={"public_key": wrong_size_public_key},
        )
        health_response = await client.post("/api/v1/kem/keypair")

    assert invalid_response.status_code == 400
    assert invalid_response.json()["detail"] == "encapsulation failed"
    assert health_response.status_code == 200


@pytest.mark.skipif(not RUN_REAL_ENGINE_TESTS, reason="real engine integration test is disabled")
@pytest.mark.asyncio
async def test_real_mlkem_variants_benchmark():
    expected_sizes = {
        "ML-KEM-512": (800, 768, 32),
        "ML-KEM-768": (1184, 1088, 32),
        "ML-KEM-1024": (1568, 1568, 32),
    }

    async with AsyncClient(base_url=PQC_API_URL, timeout=30.0) as client:
        response = await client.post("/api/v1/benchmark/run", json={"iterations": 1})

    assert response.status_code == 200
    results = {item["algorithm"]: item for item in response.json()["results"]}

    for algorithm, (public_key_bytes, ciphertext_bytes, shared_secret_bytes) in expected_sizes.items():
        assert results[algorithm]["public_key_bytes"] == public_key_bytes
        assert results[algorithm]["ciphertext_bytes"] == ciphertext_bytes
        assert results[algorithm]["secret_or_shared_bytes"] == shared_secret_bytes
