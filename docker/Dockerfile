# ==============================================================================
# Portal Web SPMB — Multi-Stage Production Dockerfile (Linux Docker)
# 100% Offline Runtime Assets (Vite bundle + local fonts + Indonesian lang baked)
# ==============================================================================

ARG NODE_IMAGE=node:26-trixie-slim
ARG RUST_IMAGE=rust:1-slim-trixie

# Stage 1: Build offline frontend bundle (React + TypeScript + Tailwind + @fontsource)
FROM ${NODE_IMAGE} AS frontend-builder
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN npm ci

COPY vite.config.ts tsconfig.json ./
COPY resources ./resources
COPY public ./public

RUN npm run build

# Stage 2: Build Rust release binary (Laravel Rust requires Rust >= 1.99)
FROM ${RUST_IMAGE} AS backend-builder
WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    pkg-config \
    libssl-dev \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Pre-build dependencies in a cached Docker layer so code edits in src/ do not
# recompile every crate from scratch (speeds up both GHCR CI and local git-clone builds).
COPY Cargo.toml Cargo.lock build.rs ./
RUN mkdir -p src \
    && printf 'pub fn _stub() {}\n' > src/lib.rs \
    && printf 'fn main() {}\n' > src/main.rs \
    && cargo build --release --locked \
    && rm -rf src target/release/spmb target/release/spmb.d \
        target/release/deps/app-* target/release/deps/libapp-* target/release/deps/spmb-* \
        target/release/.fingerprint/app-* target/release/.fingerprint/spmb-* \
        target/release/build/spmb-*

COPY CHANGELOG.md ./
COPY database ./database
COPY lang ./lang
COPY src ./src
COPY resources/views ./resources/views

RUN touch src/lib.rs src/main.rs && cargo build --release --locked

# Stage 3: Minimal Linux runtime image (single Rust binary + offline assets + lang)
FROM debian:trixie-slim AS runtime
WORKDIR /app

ARG SPMB_UID=1000
ARG SPMB_GID=1000

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    libssl3t64 \
    tzdata \
    && rm -rf /var/lib/apt/lists/* \
    && groupadd --gid "${SPMB_GID}" spmb \
    && useradd --uid "${SPMB_UID}" --gid "${SPMB_GID}" --create-home --shell /usr/sbin/nologin spmb

ARG DEFAULT_SERVER_PORT=8080

ENV TZ=Asia/Jakarta
ENV APP_ENV=production
ENV APP_DEBUG=false
ENV APP_LOCALE=id
ENV APP_FALLBACK_LOCALE=id
ENV SERVER_HOST=0.0.0.0
ENV SERVER_PORT=${DEFAULT_SERVER_PORT}

COPY --from=backend-builder /app/target/release/spmb /usr/local/bin/spmb
COPY --from=frontend-builder /app/public /app/public
COPY resources/views /app/resources/views
COPY lang /app/lang

RUN mkdir -p /app/storage/app/private /app/storage/app/public /app/storage/framework /app/storage/logs \
    && chown -R spmb:spmb /app

USER spmb
EXPOSE ${DEFAULT_SERVER_PORT}

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
    CMD ["bash", "-c", "exec 3<>/dev/tcp/127.0.0.1/${SERVER_PORT:-8080} && printf 'GET /up HTTP/1.1\\r\\nHost: localhost\\r\\nConnection: close\\r\\n\\r\\n' >&3 && grep -q '200 OK' <&3"]

CMD ["sh", "-c", "exec spmb serve --host \"${SERVER_HOST:-0.0.0.0}\" --port \"${SERVER_PORT:-8080}\""]
