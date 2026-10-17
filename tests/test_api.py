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
    assert len(data["results"]) == 4
    algorithms = {r["algorithm"] for r in data["results"]}
    assert algorithms == {"RSA-2048", "ML-KEM-512", "ML-KEM-768", "ML-KEM-1024"}
    res_map = {r["algorithm"]: r for r in data["results"]}
    assert res_map["ML-KEM-512"]["public_key_bytes"] == 800
    assert res_map["ML-KEM-512"]["ciphertext_bytes"] == 768
    assert res_map["ML-KEM-512"]["secret_or_shared_bytes"] == 32

    assert res_map["ML-KEM-768"]["public_key_bytes"] == 1184
    assert res_map["ML-KEM-768"]["ciphertext_bytes"] == 1088
    assert res_map["ML-KEM-768"]["secret_or_shared_bytes"] == 32

    assert res_map["ML-KEM-1024"]["public_key_bytes"] == 1568
    assert res_map["ML-KEM-1024"]["ciphertext_bytes"] == 1568
    assert res_map["ML-KEM-1024"]["secret_or_shared_bytes"] == 32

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
    assert "Kuantum Geçiş" in resp.text
    assert "page-overview" in resp.text
    assert "page-experiment" in resp.text
    assert "page-history" in resp.text
    assert "page-reports" in resp.text
    assert "ML-KEM-512" in resp.text
    assert "ML-KEM-768" in resp.text
    assert "card-rsa" in resp.text
    assert "card-mlkem512" in resp.text
    assert "card-mlkem768" in resp.text
    assert "card-mlkem1024" in resp.text
    assert "benchmark-table" in resp.text
    assert "row-rsa" in resp.text
    assert "row-mlkem512" in resp.text
    assert "row-mlkem768" in resp.text
    assert "row-mlkem1024" in resp.text
    assert "card-dsa" in resp.text
    assert "dashboard.js" in resp.text


@pytest.mark.asyncio
async def test_mock_engine_keypair():
    from app.mock_engine import handle_request

    result = handle_request({"op": "keypair", "algorithm": "ML-KEM-768"})
    assert result["status"] == "ok"
    assert len(base64.b64decode(result["public_key"])) == MLKEM768_PK_BYTES
    assert len(base64.b64decode(result["secret_key"])) == MLKEM768_SK_BYTES


@pytest.mark.asyncio
async def test_mock_engine_all_mlkem_levels():
    from app.mock_engine import handle_request

    for alg, pk_size, sk_size, ct_size, ss_size in [
        ("ML-KEM-512", 800, 1632, 768, 32),
        ("ML-KEM-768", 1184, 2400, 1088, 32),
        ("ML-KEM-1024", 1568, 3168, 1568, 32),
    ]:
        kp = handle_request({"op": "keypair", "algorithm": alg})
        assert kp["status"] == "ok"
        pk_bytes = base64.b64decode(kp["public_key"])
        sk_bytes = base64.b64decode(kp["secret_key"])
        assert len(pk_bytes) == pk_size
        assert len(sk_bytes) == sk_size

        enc = handle_request({"op": "encapsulate", "algorithm": alg, "public_key": kp["public_key"]})
        assert enc["status"] == "ok"
        ct_bytes = base64.b64decode(enc["ciphertext"])
        ss_bytes = base64.b64decode(enc["shared_secret"])
        assert len(ct_bytes) == ct_size
        assert len(ss_bytes) == ss_size

        dec = handle_request(
            {
                "op": "decapsulate",
                "algorithm": alg,
                "ciphertext": enc["ciphertext"],
                "secret_key": kp["secret_key"],
            }
        )
        assert dec["status"] == "ok"
        dec_ss_bytes = base64.b64decode(dec["shared_secret"])
        assert dec_ss_bytes == ss_bytes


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


@pytest.mark.asyncio
async def test_hybrid_encrypt(client: AsyncClient):
    resp = await client.post("/api/v1/hybrid/encrypt", json={"plaintext": "Hello, quantum world!"})
    assert resp.status_code == 200
    data = resp.json()
    assert data["status"] == "ok"
    assert "kem_ciphertext" in data
    assert "secret_key" in data
    assert "aes_ciphertext" in data
    assert "nonce" in data
    assert "tag" in data
    assert data["execution_time_us"] > 0

    base64.b64decode(data["kem_ciphertext"], validate=True)
    base64.b64decode(data["secret_key"], validate=True)
    base64.b64decode(data["aes_ciphertext"], validate=True)
    nonce_bytes = base64.b64decode(data["nonce"], validate=True)
    tag_bytes = base64.b64decode(data["tag"], validate=True)
    assert len(nonce_bytes) == 12
    assert len(tag_bytes) == 16


@pytest.mark.asyncio
async def test_hybrid_roundtrip(client: AsyncClient):
    original_text = "Kuantum güvenli hibrit şifreleme testi! 🔐"

    enc_resp = await client.post("/api/v1/hybrid/encrypt", json={"plaintext": original_text})
    assert enc_resp.status_code == 200
    enc_data = enc_resp.json()
    assert enc_data["status"] == "ok"

    dec_resp = await client.post(
        "/api/v1/hybrid/decrypt",
        json={
            "kem_ciphertext": enc_data["kem_ciphertext"],
            "secret_key": enc_data["secret_key"],
            "aes_ciphertext": enc_data["aes_ciphertext"],
            "nonce": enc_data["nonce"],
            "tag": enc_data["tag"],
        },
    )
    assert dec_resp.status_code == 200
    dec_data = dec_resp.json()
    assert dec_data["status"] == "ok"
    assert dec_data["plaintext"] == original_text
    assert dec_data["execution_time_us"] > 0


@pytest.mark.asyncio
async def test_hybrid_encrypt_empty_plaintext(client: AsyncClient):
    resp = await client.post("/api/v1/hybrid/encrypt", json={"plaintext": ""})
    assert resp.status_code == 422


@pytest.mark.asyncio
async def test_mock_engine_encrypt_decrypt():
    from app.mock_engine import handle_request

    key = base64.b64encode(os.urandom(32)).decode()
    plaintext_bytes = b"test data for AES-GCM"
    plaintext_b64 = base64.b64encode(plaintext_bytes).decode()

    enc_result = handle_request(
        {
            "op": "encrypt",
            "plaintext_b64": plaintext_b64,
            "key_b64": key,
        }
    )
    assert enc_result["status"] == "ok"
    assert "ciphertext_b64" in enc_result
    assert "nonce_b64" in enc_result
    assert "tag_b64" in enc_result

    dec_result = handle_request(
        {
            "op": "decrypt",
            "ciphertext_b64": enc_result["ciphertext_b64"],
            "nonce_b64": enc_result["nonce_b64"],
            "tag_b64": enc_result["tag_b64"],
            "key_b64": key,
        }
    )
    assert dec_result["status"] == "ok"
    recovered = base64.b64decode(dec_result["plaintext_b64"])
    assert recovered == plaintext_bytes


@pytest.mark.asyncio
async def test_dashboard_has_hybrid_section(client: AsyncClient):
    resp = await client.get("/")
    assert resp.status_code == 200
    assert "Hibrit Veri" in resp.text
    assert "hybrid-plaintext" in resp.text
    assert "btn-hybrid-encrypt" in resp.text


@pytest.mark.asyncio
async def test_dsa_keypair(client: AsyncClient):
    resp = await client.post("/api/v1/dsa/keypair")
    assert resp.status_code == 200
    data = resp.json()
    assert data["algorithm"] == "ML-DSA-65"
    assert len(base64.b64decode(data["public_key_b64"])) == 1952
    assert len(base64.b64decode(data["secret_key_b64"])) == 4032
    assert data["execution_time_us"] >= 0


@pytest.mark.asyncio
async def test_dsa_sign_and_verify(client: AsyncClient):
    kp_resp = await client.post("/api/v1/dsa/keypair")
    assert kp_resp.status_code == 200
    kp = kp_resp.json()

    message = b"Test message for ML-DSA signature"
    message_b64 = base64.b64encode(message).decode()
    sign_resp = await client.post(
        "/api/v1/dsa/sign",
        json={"message_b64": message_b64, "secret_key_b64": kp["secret_key_b64"]},
    )
    assert sign_resp.status_code == 200
    sig_data = sign_resp.json()
    assert sig_data["algorithm"] == "ML-DSA-65"
    assert len(base64.b64decode(sig_data["signature_b64"])) == 3309

    verify_resp = await client.post(
        "/api/v1/dsa/verify",
        json={
            "message_b64": message_b64,
            "signature_b64": sig_data["signature_b64"],
            "public_key_b64": kp["public_key_b64"],
        },
    )
    assert verify_resp.status_code == 200
    ver_data = verify_resp.json()
    assert ver_data["valid"] is True

    tampered_msg_b64 = base64.b64encode(b"Tampered message content").decode()
    tampered_verify = await client.post(
        "/api/v1/dsa/verify",
        json={
            "message_b64": tampered_msg_b64,
            "signature_b64": sig_data["signature_b64"],
            "public_key_b64": kp["public_key_b64"],
        },
    )
    assert tampered_verify.status_code == 200
    tampered_data = tampered_verify.json()
    assert tampered_data["valid"] is False

    corrupted_sig = bytearray(base64.b64decode(sig_data["signature_b64"]))
    corrupted_sig[0] ^= 0x01
    corrupted_verify = await client.post(
        "/api/v1/dsa/verify",
        json={
            "message_b64": message_b64,
            "signature_b64": base64.b64encode(corrupted_sig).decode(),
            "public_key_b64": kp["public_key_b64"],
        },
    )
    assert corrupted_verify.status_code == 200
    corrupted_data = corrupted_verify.json()
    assert corrupted_data["valid"] is False
