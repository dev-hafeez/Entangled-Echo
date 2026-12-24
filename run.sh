#!/usr/bin/env bash
set -e

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$PROJECT_ROOT"

GREEN='\033[0;32m'
BLUE='\033[0;34m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' 

echo "Starting EntangledEcho (local storage: $PROJECT_ROOT/storage)"
mkdir -p storage/profiles storage/posts storage/post-media services/ml/artifacts
WEB_PORT="${WEB_PORT:-3000}"

port_in_use() {
    ss -ltn "sport = :$1" 2>/dev/null | grep -q LISTEN
}

# PIDs listening on a TCP port
port_pids() {
    ss -lptnH "sport = :$1" 2>/dev/null | grep -o 'pid=[0-9]*' | cut -d= -f2 | sort -u
}

# True if the process runs from (or was started with a path inside) this project
is_project_process() {
    local cwd cmd
    cwd=$(readlink "/proc/$1/cwd" 2>/dev/null || true)
    cmd=$(tr '\0' ' ' < "/proc/$1/cmdline" 2>/dev/null || true)
    [[ "$cwd" == "$PROJECT_ROOT"* || "$cmd" == *"$PROJECT_ROOT"* ]]
}

# Stop leftover EntangledEcho servers on our ports; never touch anything else.
cleanup_ports() {
    for port in "$WEB_PORT" 4000 8001; do
        for p in $(port_pids "$port"); do
            if is_project_process "$p"; then
                echo -e "${YELLOW}Stopping leftover EntangledEcho process on :$port (PID $p)...${NC}"
                kill -TERM "$p" 2>/dev/null || true
                sleep 0.5
                kill -0 "$p" 2>/dev/null && kill -9 "$p" 2>/dev/null || true
            fi
        done
    done
}

cleanup_ports

for port in 4000 8001; do
    if port_in_use "$port"; then
        echo -e "${RED}Port :$port is used by another program (not this project). Stop it and re-run.${NC}"
        exit 1
    fi
done

# If the web port is still held (e.g. by a root-owned Docker container), pick the next free one
while port_in_use "$WEB_PORT"; do
    echo -e "${YELLOW}Port :$WEB_PORT is held by a process this script cannot stop; trying :$((WEB_PORT + 1))...${NC}"
    WEB_PORT=$((WEB_PORT + 1))
done

# The API only accepts browser requests from the web app's origin
export WEB_ORIGIN="${WEB_ORIGIN:-http://localhost:$WEB_PORT,http://127.0.0.1:$WEB_PORT}"

# 3. Trap exit signals to gracefully terminate all child background processes
cleanup_processes() {
    # Unset trap to prevent recursive calls on exit
    trap - SIGINT SIGTERM EXIT
    echo ""
    echo -e "${YELLOW}🛑 Shutting down EntangledEcho services cleanly...${NC}"

    # Terminate process trees of child jobs to avoid orphaned server processes
    for pid in "$PID_WEB" "$PID_API" "$PID_ML"; do
        if [ -n "$pid" ]; then
            pkill -P "$pid" 2>/dev/null || true
            kill -SIGTERM "$pid" 2>/dev/null || true
        fi
    done

    sleep 0.3

    for pid in "$PID_WEB" "$PID_API" "$PID_ML"; do
        if [ -n "$pid" ]; then
            kill -9 "$pid" 2>/dev/null || true
        fi
    done

    cleanup_ports
    echo -e "${GREEN}✓ All services stopped.${NC}"
    exit 0
}

trap cleanup_processes SIGINT SIGTERM EXIT

# 4. Check whether to run in dev mode or production build mode
MODE="start"
if [ "$1" = "dev" ]; then
    MODE="dev"
    echo -e "${BLUE}Mode: Development (Live reload enabled)${NC}"
else
    MODE="start"
    echo -e "${BLUE}Mode: Production/Standard (Fast start)${NC}"
    # Verify web production build exists (check BUILD_ID)
    if [ ! -f "apps/web/.next/BUILD_ID" ]; then
        echo -e "${YELLOW}Building Web frontend for production...${NC}"
        NEXT_IGNORE_INCORRECT_LOCKFILE=1 pnpm --filter web build
    fi
fi

# 5. Start Python ML Service (Port 8001)
echo -e "${GREEN}[1/3] Launching Python ML Service on http://localhost:8001 ...${NC}"
python3 -m uvicorn main:app --app-dir services/ml --host 127.0.0.1 --port 8001 &
PID_ML=$!

# 6. Start API & Scraper Worker (Port 4000)
echo -e "${GREEN}[2/3] Launching API & Local Scraper Worker on http://localhost:4000 ...${NC}"
if [ "$MODE" = "dev" ]; then
    pnpm --filter api dev &
else
    pnpm --filter api start &
fi
PID_API=$!

# 7. Start Web Next.js Frontend (Port 3000)
echo -e "${GREEN}[3/3] Launching Web Frontend on http://localhost:$WEB_PORT ...${NC}"
if [ "$MODE" = "dev" ]; then
    pnpm --filter web exec next dev -p "$WEB_PORT" &
else
    pnpm --filter web exec next start -p "$WEB_PORT" &
fi
PID_WEB=$!

# Wait 3 seconds for initial bindings
sleep 3

# Verify background processes are actually alive
FAILED=0
if ! kill -0 "$PID_ML" 2>/dev/null; then
    echo -e "${RED}✗ Python ML Service failed to start on port 8001!${NC}"
    FAILED=1
fi
if ! kill -0 "$PID_API" 2>/dev/null; then
    echo -e "${RED}✗ API & Local Scraper Worker failed to start on port 4000!${NC}"
    FAILED=1
fi
if ! kill -0 "$PID_WEB" 2>/dev/null; then
    echo -e "${RED}✗ Web Frontend failed to start on port $WEB_PORT!${NC}"
    FAILED=1
fi

if [ "$FAILED" -eq 1 ]; then
    echo -e "${RED}Startup aborted: one or more services crashed. Check logs above.${NC}"
    exit 1
fi

# Wait for the API to answer before declaring success
for _ in $(seq 1 40); do
    curl -sf http://localhost:4000/health >/dev/null 2>&1 && break
    sleep 1
done
if curl -sf http://localhost:4000/health >/dev/null 2>&1; then
    echo -e "${GREEN}✓ EntangledEcho is running: web http://localhost:$WEB_PORT · API http://localhost:4000 · ML http://localhost:8001${NC}"
else
    echo -e "${YELLOW}API has not answered /health yet; check the logs above.${NC}"
fi
echo -e "${CYAN}Press Ctrl+C to stop all services.${NC}"

# Keep running and monitor processes
wait
