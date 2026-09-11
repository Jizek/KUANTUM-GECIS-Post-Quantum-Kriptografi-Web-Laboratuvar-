from app.schemas import (
    DecapRequest,
    DecapResponse,
    EncapRequest,
    EncapResponse,
    KeypairResponse,
)
from app.uds_client import (
    UDSConnectionRefusedError,
    UDSError,
    UDSTimeoutError,
    send_request,
)
from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/api/v1/kem", tags=["kem"])


def _map_uds_exception(exc: UDSError) -> HTTPException:
    if isinstance(exc, UDSTimeoutError):
        return HTTPException(status_code=504, detail=str(exc))
    if isinstance(exc, UDSConnectionRefusedError):
        return HTTPException(status_code=502, detail=str(exc))
    return HTTPException(status_code=400, detail=str(exc))


@router.post("/keypair", response_model=KeypairResponse)
async def keypair() -> KeypairResponse:
    try:
        result = await send_request({"op": "keypair", "algorithm": "ML-KEM-768"})
    except UDSError as exc:
        raise _map_uds_exception(exc) from exc

    if result.get("status") == "error":
        raise HTTPException(status_code=400, detail=result.get("error_message", "engine error"))

    return KeypairResponse(**result)


@router.post("/encapsulate", response_model=EncapResponse)
async def encapsulate(req: EncapRequest) -> EncapResponse:
    try:
        result = await send_request(
            {
                "op": "encapsulate",
                "algorithm": "ML-KEM-768",
                "public_key": req.public_key,
            }
        )
    except UDSError as exc:
        raise _map_uds_exception(exc) from exc

    if result.get("status") == "error":
        raise HTTPException(status_code=400, detail=result.get("error_message", "engine error"))

    return EncapResponse(**result)


@router.post("/decapsulate", response_model=DecapResponse)
async def decapsulate(req: DecapRequest) -> DecapResponse:
    try:
        result = await send_request(
            {
                "op": "decapsulate",
                "algorithm": "ML-KEM-768",
                "ciphertext": req.ciphertext,
                "secret_key": req.secret_key,
            }
        )
    except UDSError as exc:
        raise _map_uds_exception(exc) from exc

    if result.get("status") == "error":
        raise HTTPException(status_code=400, detail=result.get("error_message", "engine error"))

    return DecapResponse(**result)
