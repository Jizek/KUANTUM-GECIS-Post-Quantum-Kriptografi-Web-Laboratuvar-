import base64
import time

from app.schemas import (
    HybridDecryptRequest,
    HybridDecryptResponse,
    HybridEncryptRequest,
    HybridEncryptResponse,
)
from app.uds_client import (
    UDSError,
    send_request,
)
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/v1/hybrid", tags=["hybrid"])


@router.post("/encrypt", response_model=HybridEncryptResponse)
async def hybrid_encrypt(req: HybridEncryptRequest) -> HybridEncryptResponse:
    t0 = time.perf_counter_ns()

    try:
        kp = await send_request({"op": "keypair", "algorithm": "ML-KEM-768"})
        if kp.get("status") == "error":
            raise HTTPException(status_code=400, detail=kp.get("error_message", "keypair failed"))

        enc = await send_request(
            {
                "op": "encapsulate",
                "algorithm": "ML-KEM-768",
                "public_key": kp["public_key"],
            }
        )
        if enc.get("status") == "error":
            raise HTTPException(status_code=400, detail=enc.get("error_message", "encapsulation failed"))

        plaintext_b64 = base64.b64encode(req.plaintext.encode("utf-8")).decode()
        aes_result = await send_request(
            {
                "op": "encrypt",
                "plaintext_b64": plaintext_b64,
                "key_b64": enc["shared_secret"],
            }
        )
        if aes_result.get("status") == "error":
            raise HTTPException(status_code=400, detail=aes_result.get("error_message", "encryption failed"))

    except UDSError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    elapsed_us = (time.perf_counter_ns() - t0) / 1000.0

    return HybridEncryptResponse(
        status="ok",
        kem_ciphertext=enc["ciphertext"],
        secret_key=kp["secret_key"],
        aes_ciphertext=aes_result["ciphertext_b64"],
        nonce=aes_result["nonce_b64"],
        tag=aes_result["tag_b64"],
        execution_time_us=round(elapsed_us, 2),
    )


@router.post("/decrypt", response_model=HybridDecryptResponse)
async def hybrid_decrypt(req: HybridDecryptRequest) -> HybridDecryptResponse:
    t0 = time.perf_counter_ns()

    try:
        dec = await send_request(
            {
                "op": "decapsulate",
                "algorithm": "ML-KEM-768",
                "ciphertext": req.kem_ciphertext,
                "secret_key": req.secret_key,
            }
        )
        if dec.get("status") == "error":
            raise HTTPException(status_code=400, detail=dec.get("error_message", "decapsulation failed"))

        aes_result = await send_request(
            {
                "op": "decrypt",
                "ciphertext_b64": req.aes_ciphertext,
                "nonce_b64": req.nonce,
                "tag_b64": req.tag,
                "key_b64": dec["shared_secret"],
            }
        )
        if aes_result.get("status") == "error":
            raise HTTPException(status_code=400, detail=aes_result.get("error_message", "decryption failed"))

    except UDSError as exc:
        raise HTTPException(status_code=502, detail=str(exc)) from exc

    elapsed_us = (time.perf_counter_ns() - t0) / 1000.0

    plaintext_bytes = base64.b64decode(aes_result["plaintext_b64"])
    plaintext = plaintext_bytes.decode("utf-8")

    return HybridDecryptResponse(
        status="ok",
        plaintext=plaintext,
        execution_time_us=round(elapsed_us, 2),
    )
