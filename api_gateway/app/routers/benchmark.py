import base64
import time

from app.schemas import (
    BenchmarkResponse,
    BenchmarkResultItem,
    BenchmarkRunRequest,
)
from app.uds_client import send_request
from cryptography.hazmat.primitives import hashes
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/v1/benchmark", tags=["benchmark"])

RSA_KEY_SIZE = 2048
RSA_PUB_KEY_DER_BYTES = 294
RSA_CIPHERTEXT_BYTES = 256

MLKEM_ALGORITHMS = ("ML-KEM-512", "ML-KEM-768", "ML-KEM-1024")


@router.post("/run", response_model=BenchmarkResponse)
async def run_benchmark(req: BenchmarkRunRequest) -> BenchmarkResponse:
    rsa_keygen_ns = 0.0
    rsa_encrypt_ns = 0.0
    rsa_decrypt_ns = 0.0
    rsa_plaintext = b"benchmark-payload-32-bytes!!12345"

    mlkem_data = {
        alg: {
            "keygen_ns": 0.0,
            "encap_ns": 0.0,
            "decap_ns": 0.0,
            "pk_bytes": 0,
            "ct_bytes": 0,
            "ss_bytes": 0,
        }
        for alg in MLKEM_ALGORITHMS
    }

    for _ in range(req.iterations):
        t0 = time.perf_counter_ns()
        priv = rsa.generate_private_key(public_exponent=65537, key_size=RSA_KEY_SIZE)
        pub = priv.public_key()
        rsa_keygen_ns += time.perf_counter_ns() - t0

        t0 = time.perf_counter_ns()
        ct = pub.encrypt(
            rsa_plaintext,
            padding.OAEP(
                mgf=padding.MGF1(algorithm=hashes.SHA256()),
                algorithm=hashes.SHA256(),
                label=None,
            ),
        )
        rsa_encrypt_ns += time.perf_counter_ns() - t0

        t0 = time.perf_counter_ns()
        priv.decrypt(
            ct,
            padding.OAEP(
                mgf=padding.MGF1(algorithm=hashes.SHA256()),
                algorithm=hashes.SHA256(),
                label=None,
            ),
        )
        rsa_decrypt_ns += time.perf_counter_ns() - t0

        for alg in MLKEM_ALGORITHMS:
            t0 = time.perf_counter_ns()
            kp = await send_request({"op": "keypair", "algorithm": alg})
            mlkem_data[alg]["keygen_ns"] += time.perf_counter_ns() - t0
            if kp.get("status") != "ok":
                raise HTTPException(status_code=502, detail=f"{alg} keypair failed")

            t0 = time.perf_counter_ns()
            enc = await send_request(
                {
                    "op": "encapsulate",
                    "algorithm": alg,
                    "public_key": kp["public_key"],
                }
            )
            mlkem_data[alg]["encap_ns"] += time.perf_counter_ns() - t0
            if enc.get("status") != "ok":
                raise HTTPException(status_code=502, detail=f"{alg} encapsulation failed")

            t0 = time.perf_counter_ns()
            dec = await send_request(
                {
                    "op": "decapsulate",
                    "algorithm": alg,
                    "ciphertext": enc["ciphertext"],
                    "secret_key": kp["secret_key"],
                }
            )
            mlkem_data[alg]["decap_ns"] += time.perf_counter_ns() - t0
            if dec.get("status") != "ok":
                raise HTTPException(status_code=502, detail=f"{alg} decapsulation failed")
            if enc["shared_secret"] != dec["shared_secret"]:
                raise HTTPException(status_code=500, detail=f"{alg} shared secrets do not match")

            mlkem_data[alg]["pk_bytes"] = len(base64.b64decode(kp["public_key"]))
            mlkem_data[alg]["ct_bytes"] = len(base64.b64decode(enc["ciphertext"]))
            mlkem_data[alg]["ss_bytes"] = len(base64.b64decode(dec["shared_secret"]))

    rsa_keygen_us = rsa_keygen_ns / req.iterations / 1000.0
    rsa_encrypt_us = rsa_encrypt_ns / req.iterations / 1000.0
    rsa_decrypt_us = rsa_decrypt_ns / req.iterations / 1000.0

    rsa_item = BenchmarkResultItem(
        algorithm="RSA-2048",
        keygen_us=round(rsa_keygen_us, 2),
        encrypt_or_encap_us=round(rsa_encrypt_us, 2),
        decrypt_or_decap_us=round(rsa_decrypt_us, 2),
        total_us=round(rsa_keygen_us + rsa_encrypt_us + rsa_decrypt_us, 2),
        public_key_bytes=RSA_PUB_KEY_DER_BYTES,
        ciphertext_bytes=RSA_CIPHERTEXT_BYTES,
        secret_or_shared_bytes=len(rsa_plaintext),
    )

    mlkem_items = [
        BenchmarkResultItem(
            algorithm=alg,
            keygen_us=round(mlkem_data[alg]["keygen_ns"] / req.iterations / 1000.0, 2),
            encrypt_or_encap_us=round(mlkem_data[alg]["encap_ns"] / req.iterations / 1000.0, 2),
            decrypt_or_decap_us=round(mlkem_data[alg]["decap_ns"] / req.iterations / 1000.0, 2),
            total_us=round(
                (mlkem_data[alg]["keygen_ns"] + mlkem_data[alg]["encap_ns"] + mlkem_data[alg]["decap_ns"])
                / req.iterations
                / 1000.0,
                2,
            ),
            public_key_bytes=mlkem_data[alg]["pk_bytes"],
            ciphertext_bytes=mlkem_data[alg]["ct_bytes"],
            secret_or_shared_bytes=mlkem_data[alg]["ss_bytes"],
        )
        for alg in MLKEM_ALGORITHMS
    ]

    return BenchmarkResponse(
        iterations=req.iterations,
        results=[rsa_item, *mlkem_items],
    )
