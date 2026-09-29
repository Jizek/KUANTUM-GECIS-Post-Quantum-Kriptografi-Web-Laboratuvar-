import pytest
from app import uds_client


class FakeReader:
    async def readline(self) -> bytes:
        return b'{"status":"error","error_message":"unsupported algorithm"}\n'


class FakeWriter:
    def write(self, _payload: bytes) -> None:
        pass

    async def drain(self) -> None:
        pass

    def close(self) -> None:
        pass

    async def wait_closed(self) -> None:
        pass


@pytest.mark.asyncio
async def test_real_engine_error_is_not_redirected_to_mock(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_open_unix_connection(_socket_path: str):
        return FakeReader(), FakeWriter()

    def fail_if_mock_is_called(_data: dict) -> dict:
        raise AssertionError("real engine mode must not call mock engine")

    monkeypatch.setattr(uds_client.settings, "USE_MOCK_ENGINE", False)
    monkeypatch.setattr(uds_client.asyncio, "open_unix_connection", fake_open_unix_connection, raising=False)
    monkeypatch.setattr(uds_client, "mock_handle", fail_if_mock_is_called)

    result = await uds_client.send_request({"op": "keypair", "algorithm": "unsupported-test-algorithm"})

    assert result == {"status": "error", "error_message": "unsupported algorithm"}
