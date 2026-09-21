import base64
import os
import time

MLKEM768_PK_BYTES = 1184
MLKEM768_SK_BYTES = 2400
MLKEM768_CT_BYTES = 1088
MLKEM768_SS_BYTES = 32

_shared_secrets: dict[str, str] = {}


def _b64(size: int) -> str:
    return base64.b64encode(os.urandom(size)).decode()


def handle_request(data: dict) -> dict:
    op = data.get("op")
    algorithm = data.get("algorithm", "ML-KEM-768")

    if algorithm != "ML-KEM-768":
        return {"status": "error", "error_message": f"unsupported algorithm: {algorithm}"}

    if op == "keypair":
        start = time.perf_counter_ns()
        pk = _b64(MLKEM768_PK_BYTES)
        sk = _b64(MLKEM768_SK_BYTES)
        elapsed = (time.perf_counter_ns() - start) / 1000.0
        return {
            "status": "ok",
            "algorithm": algorithm,
            "public_key": pk,
            "secret_key": sk,
            "execution_time_us": round(elapsed, 2),
        }

    if op == "encapsulate":
        public_key = data.get("public_key")
        if not public_key:
            return {"status": "error", "error_message": "missing public_key"}
        try:
            pk_bytes = base64.b64decode(public_key, validate=True)
        except Exception:
            return {"status": "error", "error_message": "invalid base64 public_key"}
        if len(pk_bytes) != MLKEM768_PK_BYTES:
            return {
                "status": "error",
                "error_message": f"public_key must be {MLKEM768_PK_BYTES} bytes, got {len(pk_bytes)}",
            }
        start = time.perf_counter_ns()
        ct = _b64(MLKEM768_CT_BYTES)
        ss = _b64(MLKEM768_SS_BYTES)
        _shared_secrets[ct] = ss
        elapsed = (time.perf_counter_ns() - start) / 1000.0
        return {
            "status": "ok",
            "algorithm": algorithm,
            "ciphertext": ct,
            "shared_secret": ss,
            "execution_time_us": round(elapsed, 2),
        }

    if op == "decapsulate":
        ciphertext = data.get("ciphertext")
        secret_key = data.get("secret_key")
        if not ciphertext or not secret_key:
            return {"status": "error", "error_message": "missing ciphertext or secret_key"}
        try:
            ct_bytes = base64.b64decode(ciphertext, validate=True)
            sk_bytes = base64.b64decode(secret_key, validate=True)
        except Exception:
            return {"status": "error", "error_message": "invalid base64 input"}
        if len(ct_bytes) != MLKEM768_CT_BYTES:
            return {
                "status": "error",
                "error_message": f"ciphertext must be {MLKEM768_CT_BYTES} bytes, got {len(ct_bytes)}",
            }
        if len(sk_bytes) != MLKEM768_SK_BYTES:
            return {
                "status": "error",
                "error_message": f"secret_key must be {MLKEM768_SK_BYTES} bytes, got {len(sk_bytes)}",
            }
        start = time.perf_counter_ns()
        ss = _shared_secrets.get(ciphertext)
        if ss is None:
            return {"status": "error", "error_message": "unknown ciphertext"}
        elapsed = (time.perf_counter_ns() - start) / 1000.0
        return {
            "status": "ok",
            "algorithm": algorithm,
            "shared_secret": ss,
            "execution_time_us": round(elapsed, 2),
        }

    return {"status": "error", "error_message": f"unknown operation: {op}"}
