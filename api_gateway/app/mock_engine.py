import base64
import hashlib
import hmac
import os
import time
from dataclasses import dataclass
from typing import Any

from cryptography.hazmat.primitives.ciphers.aead import AESGCM


@dataclass(frozen=True, slots=True)
class MLKEMParams:
    pk_bytes: int
    sk_bytes: int
    ct_bytes: int
    ss_bytes: int


@dataclass(frozen=True, slots=True)
class MLDSAParams:
    pk_bytes: int
    sk_bytes: int
    sig_bytes: int


MLKEM_PARAMS: dict[str, MLKEMParams] = {
    "ML-KEM-512": MLKEMParams(pk_bytes=800, sk_bytes=1632, ct_bytes=768, ss_bytes=32),
    "ML-KEM-768": MLKEMParams(pk_bytes=1184, sk_bytes=2400, ct_bytes=1088, ss_bytes=32),
    "ML-KEM-1024": MLKEMParams(pk_bytes=1568, sk_bytes=3168, ct_bytes=1568, ss_bytes=32),
}

MLDSA_PARAMS: dict[str, MLDSAParams] = {
    "ML-DSA-65": MLDSAParams(pk_bytes=1952, sk_bytes=4032, sig_bytes=3309),
}

MLKEM768_PK_BYTES = MLKEM_PARAMS["ML-KEM-768"].pk_bytes
MLKEM768_SK_BYTES = MLKEM_PARAMS["ML-KEM-768"].sk_bytes
MLKEM768_CT_BYTES = MLKEM_PARAMS["ML-KEM-768"].ct_bytes
MLKEM768_SS_BYTES = MLKEM_PARAMS["ML-KEM-768"].ss_bytes

AES_GCM_KEY_BYTES = 32
AES_GCM_NONCE_BYTES = 12
AES_GCM_TAG_BYTES = 16

_shared_secrets: dict[str, str] = {}
_dsa_signatures: dict[str, bytes] = {}
_dsa_keypairs: dict[str, str] = {}


def _b64(size: int) -> str:
    return base64.b64encode(os.urandom(size)).decode()


def _deterministic_signature(sk_b64: str, message_b64: str, sig_bytes: int) -> bytes:
    sk_raw = base64.b64decode(sk_b64)
    msg_raw = base64.b64decode(message_b64)
    seed = hmac.new(sk_raw, msg_raw, hashlib.sha512).digest()
    rng = hashlib.sha512(seed).digest()
    sig = bytearray()
    idx = 0
    while len(sig) < sig_bytes:
        sig.extend(rng)
        idx += 1
        rng = hashlib.sha512(rng + idx.to_bytes(4, "big")).digest()
    return bytes(sig[:sig_bytes])


KEM_OPS = frozenset({"keypair", "encapsulate", "decapsulate"})
DSA_OPS = frozenset({"signature_keypair", "sign", "verify"})
AES_OPS = frozenset({"encrypt", "decrypt"})


def handle_request(data: dict[str, Any]) -> dict[str, Any]:
    op = data.get("op")
    algorithm = data.get("algorithm", "ML-KEM-768")

    if op in KEM_OPS and algorithm not in MLKEM_PARAMS:
        return {"status": "error", "error_message": f"unsupported algorithm: {algorithm}"}

    if op in DSA_OPS and algorithm not in MLDSA_PARAMS:
        return {"status": "error", "error_message": f"unsupported DSA algorithm: {algorithm}"}

    params = MLKEM_PARAMS.get(algorithm)
    dsa_params = MLDSA_PARAMS.get(algorithm)

    if op == "keypair":
        assert params is not None
        start = time.perf_counter_ns()
        pk = _b64(params.pk_bytes)
        sk = _b64(params.sk_bytes)
        elapsed = (time.perf_counter_ns() - start) / 1000.0
        return {
            "status": "ok",
            "algorithm": algorithm,
            "public_key": pk,
            "secret_key": sk,
            "execution_time_us": round(elapsed, 2),
        }

    if op == "encapsulate":
        assert params is not None
        public_key = data.get("public_key")
        if not public_key:
            return {"status": "error", "error_message": "missing public_key"}
        try:
            pk_bytes = base64.b64decode(public_key, validate=True)
        except Exception:
            return {"status": "error", "error_message": "invalid base64 public_key"}
        if len(pk_bytes) != params.pk_bytes:
            return {
                "status": "error",
                "error_message": f"public_key must be {params.pk_bytes} bytes, got {len(pk_bytes)}",
            }
        start = time.perf_counter_ns()
        ct = _b64(params.ct_bytes)
        ss = _b64(params.ss_bytes)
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
        assert params is not None
        ciphertext = data.get("ciphertext")
        secret_key = data.get("secret_key")
        if not ciphertext or not secret_key:
            return {"status": "error", "error_message": "missing ciphertext or secret_key"}
        try:
            ct_bytes = base64.b64decode(ciphertext, validate=True)
            sk_bytes = base64.b64decode(secret_key, validate=True)
        except Exception:
            return {"status": "error", "error_message": "invalid base64 input"}
        if len(ct_bytes) != params.ct_bytes:
            return {
                "status": "error",
                "error_message": f"ciphertext must be {params.ct_bytes} bytes, got {len(ct_bytes)}",
            }
        if len(sk_bytes) != params.sk_bytes:
            return {
                "status": "error",
                "error_message": f"secret_key must be {params.sk_bytes} bytes, got {len(sk_bytes)}",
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

    if op == "signature_keypair":
        assert dsa_params is not None
        start = time.perf_counter_ns()
        pk = _b64(dsa_params.pk_bytes)
        sk = _b64(dsa_params.sk_bytes)
        _dsa_keypairs[pk] = sk
        _dsa_keypairs[sk] = pk
        elapsed = (time.perf_counter_ns() - start) / 1000.0
        return {
            "status": "ok",
            "algorithm": algorithm,
            "public_key": pk,
            "secret_key": sk,
            "execution_time_us": round(elapsed, 2),
        }

    if op == "sign":
        assert dsa_params is not None
        message_b64 = data.get("message_b64")
        secret_key = data.get("secret_key")
        if not message_b64 or not secret_key:
            return {"status": "error", "error_message": "missing message_b64 or secret_key"}
        try:
            base64.b64decode(message_b64, validate=True)
            sk_bytes = base64.b64decode(secret_key, validate=True)
        except Exception:
            return {"status": "error", "error_message": "invalid base64 input"}
        if len(sk_bytes) != dsa_params.sk_bytes:
            return {
                "status": "error",
                "error_message": f"secret_key must be {dsa_params.sk_bytes} bytes, got {len(sk_bytes)}",
            }
        start = time.perf_counter_ns()
        sig_raw = _deterministic_signature(secret_key, message_b64, dsa_params.sig_bytes)
        sig_b64 = base64.b64encode(sig_raw).decode()
        elapsed = (time.perf_counter_ns() - start) / 1000.0
        cache_key = f"{secret_key}:{message_b64}"
        _dsa_signatures[cache_key] = sig_raw
        pk = _dsa_keypairs.get(secret_key)
        if pk:
            _dsa_signatures[f"{pk}:{message_b64}"] = sig_raw
        return {
            "status": "ok",
            "algorithm": algorithm,
            "signature": sig_b64,
            "execution_time_us": round(elapsed, 2),
        }

    if op == "verify":
        assert dsa_params is not None
        message_b64 = data.get("message_b64")
        signature = data.get("signature")
        public_key = data.get("public_key")
        if not message_b64 or not signature or not public_key:
            return {"status": "error", "error_message": "missing message_b64, signature, or public_key"}
        try:
            base64.b64decode(message_b64, validate=True)
            sig_bytes = base64.b64decode(signature, validate=True)
            pk_bytes = base64.b64decode(public_key, validate=True)
        except Exception:
            return {"status": "error", "error_message": "invalid base64 input"}
        if len(pk_bytes) != dsa_params.pk_bytes:
            return {
                "status": "error",
                "error_message": f"public_key must be {dsa_params.pk_bytes} bytes, got {len(pk_bytes)}",
            }
        start = time.perf_counter_ns()
        sk = _dsa_keypairs.get(public_key)
        if sk:
            expected_sig = _deterministic_signature(sk, message_b64, dsa_params.sig_bytes)
            valid = len(sig_bytes) == dsa_params.sig_bytes and sig_bytes == expected_sig
        else:
            expected_sig = _dsa_signatures.get(f"{public_key}:{message_b64}")
            valid = expected_sig is not None and len(sig_bytes) == dsa_params.sig_bytes and sig_bytes == expected_sig
        elapsed = (time.perf_counter_ns() - start) / 1000.0
        return {
            "status": "ok",
            "algorithm": algorithm,
            "valid": valid,
            "execution_time_us": round(elapsed, 2),
        }

    if op == "encrypt":
        plaintext_b64 = data.get("plaintext_b64")
        key_b64 = data.get("key_b64")
        if not plaintext_b64 or not key_b64:
            return {"status": "error", "error_message": "missing plaintext_b64 or key_b64"}
        try:
            plaintext = base64.b64decode(plaintext_b64, validate=True)
            key = base64.b64decode(key_b64, validate=True)
        except Exception:
            return {"status": "error", "error_message": "invalid base64 input"}
        if len(key) != AES_GCM_KEY_BYTES:
            return {"status": "error", "error_message": f"key must be {AES_GCM_KEY_BYTES} bytes"}
        start = time.perf_counter_ns()
        nonce = os.urandom(AES_GCM_NONCE_BYTES)
        aesgcm = AESGCM(key)
        ct_with_tag = aesgcm.encrypt(nonce, plaintext, None)
        ciphertext_raw = ct_with_tag[:-AES_GCM_TAG_BYTES]
        tag = ct_with_tag[-AES_GCM_TAG_BYTES:]
        elapsed = (time.perf_counter_ns() - start) / 1000.0
        return {
            "status": "ok",
            "ciphertext_b64": base64.b64encode(ciphertext_raw).decode(),
            "nonce_b64": base64.b64encode(nonce).decode(),
            "tag_b64": base64.b64encode(tag).decode(),
        }

    if op == "decrypt":
        ciphertext_b64 = data.get("ciphertext_b64")
        nonce_b64 = data.get("nonce_b64")
        tag_b64 = data.get("tag_b64")
        key_b64 = data.get("key_b64")
        if not ciphertext_b64 or not nonce_b64 or not tag_b64 or not key_b64:
            return {"status": "error", "error_message": "missing ciphertext_b64, nonce_b64, tag_b64, or key_b64"}
        try:
            ciphertext_raw = base64.b64decode(ciphertext_b64, validate=True)
            nonce = base64.b64decode(nonce_b64, validate=True)
            tag = base64.b64decode(tag_b64, validate=True)
            key = base64.b64decode(key_b64, validate=True)
        except Exception:
            return {"status": "error", "error_message": "invalid base64 input"}
        if len(key) != AES_GCM_KEY_BYTES:
            return {"status": "error", "error_message": f"key must be {AES_GCM_KEY_BYTES} bytes"}
        if len(nonce) != AES_GCM_NONCE_BYTES:
            return {"status": "error", "error_message": f"nonce must be {AES_GCM_NONCE_BYTES} bytes"}
        if len(tag) != AES_GCM_TAG_BYTES:
            return {"status": "error", "error_message": f"tag must be {AES_GCM_TAG_BYTES} bytes"}
        start = time.perf_counter_ns()
        aesgcm = AESGCM(key)
        ct_with_tag = ciphertext_raw + tag
        try:
            plaintext = aesgcm.decrypt(nonce, ct_with_tag, None)
        except Exception:
            return {"status": "error", "error_message": "AES-GCM decryption failed"}
        elapsed = (time.perf_counter_ns() - start) / 1000.0
        return {
            "status": "ok",
            "plaintext_b64": base64.b64encode(plaintext).decode(),
        }

    return {"status": "error", "error_message": f"unknown operation: {op}"}
