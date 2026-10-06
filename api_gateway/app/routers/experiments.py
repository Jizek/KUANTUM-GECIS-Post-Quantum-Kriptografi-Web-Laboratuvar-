"""Selected real-engine experiments; responses never include keys or messages."""

import base64
import platform
import time
from typing import Literal

from app.config import settings
from app.uds_client import send_request
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field, model_validator

router = APIRouter(prefix="/api/v1/experiments", tags=["experiments"])
KEM_ALGORITHMS = ("ML-KEM-512", "ML-KEM-768", "ML-KEM-1024")


class ExperimentRequest(BaseModel):
    family: Literal["kem", "signature"] = "kem"
    algorithms: list[str] = Field(min_length=1, max_length=3)
    iterations: int = Field(default=10, ge=1, le=1000)
    profile: Literal["balanced", "speed", "size"] = "balanced"

    @model_validator(mode="after")
    def check_algorithms(self):
        supported = KEM_ALGORITHMS if self.family == "kem" else ("ML-DSA-65",)
        if len(set(self.algorithms)) != len(self.algorithms):
            raise ValueError("duplicate algorithm")
        if any(algorithm not in supported for algorithm in self.algorithms):
            raise ValueError("unsupported algorithm for selected family")
        return self


async def engine(payload: dict) -> dict:
    result = await send_request(payload)
    if result.get("status") != "ok":
        raise HTTPException(status_code=502, detail="Cryptographic engine operation failed")
    return result


@router.get("/environment")
async def environment() -> dict:
    return {
        "mode": "mock" if settings.USE_MOCK_ENGINE else "real",
        "platform": platform.system(),
        "architecture": platform.machine(),
        "algorithms": {"kem": list(KEM_ALGORITHMS), "signature": ["ML-DSA-65"]},
        "measurement": "engine execution_time_us; Base64/JSON/socket overhead excluded",
        "memory_measured": False,
        "network_measured": False,
    }


@router.post("/run")
async def run_experiment(req: ExperimentRequest) -> dict:
    started = time.perf_counter()
    results = []
    message_b64 = base64.b64encode(b"Kuantum Gecis benchmark message").decode()
    for algorithm in req.algorithms:
        totals = [0.0, 0.0, 0.0]
        for iteration in range(req.iterations + 1):
            signature = req.family == "signature"
            kp = await engine({"op": "signature_keypair" if signature else "keypair", "algorithm": algorithm})
            if signature:
                output = await engine(
                    {
                        "op": "sign",
                        "algorithm": algorithm,
                        "message_b64": message_b64,
                        "secret_key": kp["secret_key"],
                    }
                )
                recovered = await engine(
                    {
                        "op": "verify",
                        "algorithm": algorithm,
                        "message_b64": message_b64,
                        "signature": output["signature"],
                        "public_key": kp["public_key"],
                    }
                )
                if recovered.get("valid") is not True:
                    raise HTTPException(status_code=502, detail="Signature correctness check failed")
                output_bytes = len(base64.b64decode(output["signature"], validate=True))
            else:
                output = await engine({"op": "encapsulate", "algorithm": algorithm, "public_key": kp["public_key"]})
                recovered = await engine(
                    {
                        "op": "decapsulate",
                        "algorithm": algorithm,
                        "ciphertext": output["ciphertext"],
                        "secret_key": kp["secret_key"],
                    }
                )
                if output["shared_secret"] != recovered["shared_secret"]:
                    raise HTTPException(status_code=502, detail="Shared secret correctness check failed")
                output_bytes = len(base64.b64decode(output["ciphertext"], validate=True))
            if iteration > 0:
                for index, item in enumerate((kp, output, recovered)):
                    totals[index] += item["execution_time_us"]
        times = [round(value / req.iterations, 3) for value in totals]
        results.append(
            {
                "algorithm": algorithm,
                "keygen_us": times[0],
                "operation_us": times[1],
                "recovery_us": times[2],
                "total_us": round(sum(times), 3),
                "public_key_bytes": len(base64.b64decode(kp["public_key"], validate=True)),
                "secret_key_bytes": len(base64.b64decode(kp["secret_key"], validate=True)),
                "output_bytes": output_bytes,
                "correctness": True,
            }
        )
    return {
        "family": req.family,
        "profile": req.profile,
        "iterations": req.iterations,
        "warmup_iterations": 1,
        "duration_ms": round((time.perf_counter() - started) * 1000, 2),
        "environment": await environment(),
        "results": results,
    }
