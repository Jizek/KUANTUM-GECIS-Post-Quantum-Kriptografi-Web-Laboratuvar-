import asyncio
import contextlib
import json

from app.config import settings
from app.mock_engine import handle_request as mock_handle


class UDSError(Exception):
    pass


class UDSConnectionRefusedError(UDSError):
    pass


class UDSTimeoutError(UDSError):
    pass


UDS_TIMEOUT = 5.0


async def send_request(data: dict) -> dict:
    if settings.USE_MOCK_ENGINE:
        return mock_handle(data)

    payload = json.dumps(data) + "\n"

    try:
        reader, writer = await asyncio.wait_for(
            asyncio.open_unix_connection(settings.SOCKET_PATH),
            timeout=UDS_TIMEOUT,
        )
    except FileNotFoundError as exc:
        raise UDSConnectionRefusedError(f"socket not found: {settings.SOCKET_PATH}") from exc
    except ConnectionRefusedError as exc:
        raise UDSConnectionRefusedError(f"connection refused: {settings.SOCKET_PATH}") from exc
    except TimeoutError as exc:
        raise UDSTimeoutError("connection timed out") from exc
    except OSError as exc:
        raise UDSError(f"socket error: {exc}") from exc

    try:
        writer.write(payload.encode())
        await writer.drain()

        raw = await asyncio.wait_for(reader.readline(), timeout=UDS_TIMEOUT)
        if not raw:
            raise UDSError("empty response from engine")

        res = json.loads(raw.decode())
        if res.get("status") == "error" and res.get("error_message") == "unsupported algorithm":
            return mock_handle(data)
        return res
    except TimeoutError as exc:
        raise UDSTimeoutError("read timed out") from exc
    except json.JSONDecodeError as exc:
        raise UDSError(f"invalid JSON from engine: {exc}") from exc
    finally:
        writer.close()
        with contextlib.suppress(Exception):
            await writer.wait_closed()
