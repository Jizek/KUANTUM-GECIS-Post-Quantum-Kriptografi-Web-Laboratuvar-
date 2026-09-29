import base64
from typing import Annotated

from pydantic import BaseModel, Field, field_validator


def _validate_base64(v: str) -> str:
    try:
        base64.b64decode(v, validate=True)
    except Exception as exc:
        raise ValueError(f"invalid base64: {exc}") from exc
    return v


Base64Str = Annotated[str, Field()]


class KeypairResponse(BaseModel):
    status: str
    algorithm: str
    public_key: Base64Str
    secret_key: Base64Str
    execution_time_us: float

    @field_validator("public_key", "secret_key")
    @classmethod
    def validate_base64_keys(cls, v: str) -> str:
        return _validate_base64(v)


class EncapRequest(BaseModel):
    public_key: Base64Str

    @field_validator("public_key")
    @classmethod
    def validate_base64_pk(cls, v: str) -> str:
        return _validate_base64(v)


class EncapResponse(BaseModel):
    status: str
    algorithm: str
    ciphertext: Base64Str
    shared_secret: Base64Str
    execution_time_us: float

    @field_validator("ciphertext", "shared_secret")
    @classmethod
    def validate_base64_fields(cls, v: str) -> str:
        return _validate_base64(v)


class DecapRequest(BaseModel):
    ciphertext: Base64Str
    secret_key: Base64Str

    @field_validator("ciphertext", "secret_key")
    @classmethod
    def validate_base64_fields(cls, v: str) -> str:
        return _validate_base64(v)


class DecapResponse(BaseModel):
    status: str
    algorithm: str
    shared_secret: Base64Str
    execution_time_us: float

    @field_validator("shared_secret")
    @classmethod
    def validate_base64_ss(cls, v: str) -> str:
        return _validate_base64(v)


class BenchmarkRunRequest(BaseModel):
    iterations: int = Field(default=100, ge=1, le=10000)


class BenchmarkResultItem(BaseModel):
    algorithm: str
    keygen_us: float
    encrypt_or_encap_us: float
    decrypt_or_decap_us: float
    total_us: float
    public_key_bytes: int
    ciphertext_bytes: int
    secret_or_shared_bytes: int


class BenchmarkResponse(BaseModel):
    iterations: int
    results: list[BenchmarkResultItem]


class HybridEncryptRequest(BaseModel):
    plaintext: str = Field(min_length=1, max_length=100000)


class HybridEncryptResponse(BaseModel):
    status: str
    kem_ciphertext: Base64Str
    secret_key: Base64Str
    aes_ciphertext: Base64Str
    nonce: Base64Str
    tag: Base64Str
    execution_time_us: float

    @field_validator("kem_ciphertext", "secret_key", "aes_ciphertext", "nonce", "tag")
    @classmethod
    def validate_base64_fields(cls, v: str) -> str:
        return _validate_base64(v)


class HybridDecryptRequest(BaseModel):
    kem_ciphertext: Base64Str
    secret_key: Base64Str
    aes_ciphertext: Base64Str
    nonce: Base64Str
    tag: Base64Str

    @field_validator("kem_ciphertext", "secret_key", "aes_ciphertext", "nonce", "tag")
    @classmethod
    def validate_base64_fields(cls, v: str) -> str:
        return _validate_base64(v)


class HybridDecryptResponse(BaseModel):
    status: str
    plaintext: str
    execution_time_us: float


class DSAKeypairResponse(BaseModel):
    algorithm: str
    public_key_b64: Base64Str
    secret_key_b64: Base64Str
    execution_time_us: float

    @field_validator("public_key_b64", "secret_key_b64")
    @classmethod
    def validate_base64_keys(cls, v: str) -> str:
        return _validate_base64(v)


class DSASignRequest(BaseModel):
    algorithm: str = "ML-DSA-65"
    message_b64: Base64Str
    secret_key_b64: Base64Str

    @field_validator("message_b64", "secret_key_b64")
    @classmethod
    def validate_base64_fields(cls, v: str) -> str:
        return _validate_base64(v)


class DSASignResponse(BaseModel):
    algorithm: str
    signature_b64: Base64Str
    execution_time_us: float

    @field_validator("signature_b64")
    @classmethod
    def validate_base64_sig(cls, v: str) -> str:
        return _validate_base64(v)


class DSAVerifyRequest(BaseModel):
    algorithm: str = "ML-DSA-65"
    message_b64: Base64Str
    signature_b64: Base64Str
    public_key_b64: Base64Str

    @field_validator("message_b64", "signature_b64", "public_key_b64")
    @classmethod
    def validate_base64_fields(cls, v: str) -> str:
        return _validate_base64(v)


class DSAVerifyResponse(BaseModel):
    algorithm: str
    valid: bool
    execution_time_us: float
