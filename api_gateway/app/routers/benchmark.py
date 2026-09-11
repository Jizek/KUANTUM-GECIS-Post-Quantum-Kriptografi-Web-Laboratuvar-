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
from fastapi import APIRouter

router = APIRouter(prefix="/api/v1/benchmark", tags=["benchmark"])

RSA_KEY_SIZE = 2048
RSA_PUB_KEY_DER_BYTES = 294
RSA_CIPHERTEXT_BYTES = 256


def _bench_rsa(iterations: int) -> BenchmarkResultItem:
    keygen_total = 0.0
    encrypt_total = 0.0
    decrypt_total = 0.0
    plaintext = b"benchmark-payload-32-bytes!!12345"

    for _ in range(iterations):
        t0 = time.perf_counter_ns()
        private_key = rsa.generate_private_key(public_exponent=65537, key_size=RSA_KEY_SIZE)
        public_key = private_key.public_key()
        keygen_total += time.perf_counter_ns() - t0

        t0 = time.perf_counter_ns()
        ciphertext = public_key.encrypt(
            plaintext,
            padding.OAEP(
                mgf=padding.MGF1(algorithm=hashes.SHA256()),
                algorithm=hashes.SHA256(),
                label=None,
            ),
        )
        encrypt_total += time.perf_counter_ns() - t0

        t0 = time.perf_counter_ns()
        private_key.decrypt(
            ciphertext,
            padding.OAEP(
                mgf=padding.MGF1(algorithm=hashes.SHA256()),
                algorithm=hashes.SHA256(),
                label=None,
            ),
        )
        decrypt_total += time.perf_counter_ns() - t0

    keygen_us = keygen_total / iterations / 1000.0
    encrypt_us = encrypt_total / iterations / 1000.0
    decrypt_us = decrypt_total / iterations / 1000.0

    return BenchmarkResultItem(
        algorithm="RSA-2048",
        keygen_us=round(keygen_us, 2),
        encrypt_or_encap_us=round(encrypt_us, 2),
        decrypt_or_decap_us=round(decrypt_us, 2),
        total_us=round(keygen_us + encrypt_us + decrypt_us, 2),
        public_key_bytes=RSA_PUB_KEY_DER_BYTES,
        ciphertext_bytes=RSA_CIPHERTEXT_BYTES,
        secret_or_shared_bytes=len(plaintext),
    )


async def _bench_mlkem(iterations: int) -> BenchmarkResultItem:
    keygen_total = 0.0
    encap_total = 0.0
    decap_total = 0.0
    pk_bytes = 0
    ct_bytes = 0
    ss_bytes = 0

    for _ in range(iterations):
        t0 = time.perf_counter_ns()
        kp = await send_request({"op": "keypair", "algorithm": "ML-KEM-768"})
        keygen_total += time.perf_counter_ns() - t0

        t0 = time.perf_counter_ns()
        enc = await send_request(
            {
                "op": "encapsulate",
                "algorithm": "ML-KEM-768",
                "public_key": kp["public_key"],
            }
        )
        encap_total += time.perf_counter_ns() - t0

        t0 = time.perf_counter_ns()
        dec = await send_request(
            {
                "op": "decapsulate",
                "algorithm": "ML-KEM-768",
                "ciphertext": enc["ciphertext"],
                "secret_key": kp["secret_key"],
            }
        )
        decap_total += time.perf_counter_ns() - t0

        pk_bytes = len(base64.b64decode(kp["public_key"]))
        ct_bytes = len(base64.b64decode(enc["ciphertext"]))
        ss_bytes = len(base64.b64decode(dec["shared_secret"]))

    keygen_us = keygen_total / iterations / 1000.0
    encap_us = encap_total / iterations / 1000.0
    decap_us = decap_total / iterations / 1000.0

    return BenchmarkResultItem(
        algorithm="ML-KEM-768",
        keygen_us=round(keygen_us, 2),
        encrypt_or_encap_us=round(encap_us, 2),
        decrypt_or_decap_us=round(decap_us, 2),
        total_us=round(keygen_us + encap_us + decap_us, 2),
        public_key_bytes=pk_bytes,
        ciphertext_bytes=ct_bytes,
        secret_or_shared_bytes=ss_bytes,
    )


@router.post("/run", response_model=BenchmarkResponse)
async def run_benchmark(req: BenchmarkRunRequest) -> BenchmarkResponse:
    rsa_result = _bench_rsa(req.iterations)
    mlkem_result = await _bench_mlkem(req.iterations)

    return BenchmarkResponse(
        iterations=req.iterations,
        results=[rsa_result, mlkem_result],
    )
