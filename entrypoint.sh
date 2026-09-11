#!/bin/sh
set -e

crypto_engine /tmp/pqc_engine.sock &
ENGINE_PID=$!

cleanup() {
    kill -TERM "$ENGINE_PID" 2>/dev/null || true
    wait "$ENGINE_PID" 2>/dev/null || true
    rm -f /tmp/pqc_engine.sock
}

trap cleanup INT TERM EXIT

while [ ! -S /tmp/pqc_engine.sock ]; do
    sleep 0.05
done

cd /app/api_gateway
exec uvicorn app.main:app --host 0.0.0.0 --port 8000
