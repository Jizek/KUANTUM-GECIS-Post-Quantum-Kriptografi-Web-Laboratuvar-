FROM debian:bookworm-slim AS liboqs-builder
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    ca-certificates \
    cmake \
    git \
    libssl-dev \
    ninja-build \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /build
RUN git clone --depth 1 --branch main https://github.com/open-quantum-safe/liboqs.git \
    && cmake -S liboqs -B liboqs/build -GNinja -DCMAKE_INSTALL_PREFIX=/usr/local -DBUILD_SHARED_LIBS=ON -DOQS_BUILD_ONLY_LIB=ON \
    && cmake --build liboqs/build --target install

FROM debian:bookworm-slim AS engine-builder
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    cmake \
    libcjson-dev \
    libssl-dev \
    ninja-build \
    && rm -rf /var/lib/apt/lists/*
COPY --from=liboqs-builder /usr/local /usr/local
WORKDIR /app
COPY crypto_engine/ /app/crypto_engine/
RUN cmake -S crypto_engine -B crypto_engine/build -GNinja -DCMAKE_BUILD_TYPE=Release \
    && cmake --build crypto_engine/build \
    && ctest --test-dir crypto_engine/build --output-on-failure

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    libcjson1 \
    python3 \
    python3-pip \
    python3-venv \
    && rm -rf /var/lib/apt/lists/*
COPY --from=liboqs-builder /usr/local /usr/local
COPY --from=engine-builder /app/crypto_engine/build/crypto_engine /usr/local/bin/crypto_engine
RUN ldconfig

WORKDIR /app
ENV PATH="/app/venv/bin:$PATH"
RUN python3 -m venv /app/venv
COPY api_gateway/requirements.txt /app/api_gateway/requirements.txt
RUN pip install --no-cache-dir -r /app/api_gateway/requirements.txt

COPY api_gateway/ /app/api_gateway/
COPY entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

EXPOSE 8000
ENTRYPOINT ["/app/entrypoint.sh"]
