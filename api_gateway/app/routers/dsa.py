from app.schemas import (
    DSAKeypairResponse,
    DSASignRequest,
    DSASignResponse,
    DSAVerifyRequest,
    DSAVerifyResponse,
)
from app.uds_client import (
    UDSConnectionRefusedError,
    UDSError,
    UDSTimeoutError,
    send_request,
)
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/v1/dsa", tags=["dsa"])

DSA_ALGORITHM = "ML-DSA-65"


def _map_uds_exception(exc: UDSError) -> HTTPException:
    if isinstance(exc, UDSTimeoutError):
        return HTTPException(status_code=504, detail=str(exc))
    if isinstance(exc, UDSConnectionRefusedError):
        return HTTPException(status_code=502, detail=str(exc))
    return HTTPException(status_code=400, detail=str(exc))


@router.post("/keypair", response_model=DSAKeypairResponse)
async def dsa_keypair() -> DSAKeypairResponse:
    try:
        result = await send_request({"op": "signature_keypair", "algorithm": DSA_ALGORITHM})
    except UDSError as exc:
        raise _map_uds_exception(exc) from exc

    if result.get("status") == "error":
        raise HTTPException(status_code=400, detail=result.get("error_message", "engine error"))

    return DSAKeypairResponse(
        algorithm=result["algorithm"],
        public_key_b64=result["public_key"],
        secret_key_b64=result["secret_key"],
        execution_time_us=result["execution_time_us"],
    )


@router.post("/sign", response_model=DSASignResponse)
async def dsa_sign(req: DSASignRequest) -> DSASignResponse:
    try:
        result = await send_request(
            {
                "op": "sign",
                "algorithm": DSA_ALGORITHM,
                "message_b64": req.message_b64,
                "secret_key": req.secret_key_b64,
            }
        )
    except UDSError as exc:
        raise _map_uds_exception(exc) from exc

    if result.get("status") == "error":
        raise HTTPException(status_code=400, detail=result.get("error_message", "engine error"))

    return DSASignResponse(
        algorithm=result["algorithm"],
        signature_b64=result["signature"],
        execution_time_us=result["execution_time_us"],
    )


@router.post("/verify", response_model=DSAVerifyResponse)
async def dsa_verify(req: DSAVerifyRequest) -> DSAVerifyResponse:
    try:
        result = await send_request(
            {
                "op": "verify",
                "algorithm": DSA_ALGORITHM,
                "message_b64": req.message_b64,
                "signature": req.signature_b64,
                "public_key": req.public_key_b64,
            }
        )
    except UDSError as exc:
        raise _map_uds_exception(exc) from exc

    if result.get("status") == "error":
        raise HTTPException(status_code=400, detail=result.get("error_message", "engine error"))

    return DSAVerifyResponse(
        algorithm=result["algorithm"],
        valid=result["valid"],
        execution_time_us=result["execution_time_us"],
    )
