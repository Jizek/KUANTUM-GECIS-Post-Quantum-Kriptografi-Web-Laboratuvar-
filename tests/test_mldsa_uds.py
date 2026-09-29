import base64
import json
import os
import socket

import pytest

RUN_REAL_UDS_TESTS = os.getenv("RUN_REAL_UDS_TESTS", "false").lower() == "true"
PQC_SOCKET_PATH = os.getenv("PQC_SOCKET_PATH", "/tmp/pqc_engine.sock")


def send_request(socket_file, payload: dict) -> dict:
    socket_file.write((json.dumps(payload) + "\n").encode())
    socket_file.flush()
    return json.loads(socket_file.readline())


@pytest.mark.skipif(not RUN_REAL_UDS_TESTS, reason="real UDS integration test is disabled")
def test_real_mldsa_uds_roundtrip():
    message = base64.b64encode(b"ML-DSA permanent UDS test").decode()
    changed_message = base64.b64encode(b"XL-DSA permanent UDS test").decode()

    with socket.socket(socket.AF_UNIX, socket.SOCK_STREAM) as uds_socket:
        uds_socket.connect(PQC_SOCKET_PATH)
        with uds_socket.makefile("rwb") as socket_file:
            keypair = send_request(
                socket_file,
                {"op": "signature_keypair", "algorithm": "ML-DSA-65"},
            )
            assert keypair["status"] == "ok"
            assert len(base64.b64decode(keypair["public_key"], validate=True)) == 1952
            assert len(base64.b64decode(keypair["secret_key"], validate=True)) == 4032

            signed = send_request(
                socket_file,
                {
                    "op": "sign",
                    "algorithm": "ML-DSA-65",
                    "message_b64": message,
                    "secret_key": keypair["secret_key"],
                },
            )
            assert signed["status"] == "ok"
            assert len(base64.b64decode(signed["signature"], validate=True)) == 3309

            verified = send_request(
                socket_file,
                {
                    "op": "verify",
                    "algorithm": "ML-DSA-65",
                    "message_b64": message,
                    "signature": signed["signature"],
                    "public_key": keypair["public_key"],
                },
            )
            assert verified["status"] == "ok"
            assert verified["valid"] is True

            tampered_signature = bytearray(base64.b64decode(signed["signature"], validate=True))
            tampered_signature[0] ^= 0x01
            invalid_signature = send_request(
                socket_file,
                {
                    "op": "verify",
                    "algorithm": "ML-DSA-65",
                    "message_b64": message,
                    "signature": base64.b64encode(tampered_signature).decode(),
                    "public_key": keypair["public_key"],
                },
            )
            assert invalid_signature["status"] == "ok"
            assert invalid_signature["valid"] is False

            invalid_message = send_request(
                socket_file,
                {
                    "op": "verify",
                    "algorithm": "ML-DSA-65",
                    "message_b64": changed_message,
                    "signature": signed["signature"],
                    "public_key": keypair["public_key"],
                },
            )
            assert invalid_message["status"] == "ok"
            assert invalid_message["valid"] is False
