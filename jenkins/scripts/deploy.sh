#!/usr/bin/env bash
# Deploy pre-built go2case images to one environment.
#   deploy.sh <env> <image-tag> <web-port>
# Needs POSTGRES_PASSWORD and JWT_SECRET in the environment (Jenkins
# injects them from the go2case-<env>-* credentials).
set -euo pipefail

ENV_NAME="${1:?usage: deploy.sh <env> <image-tag> <web-port>}"
TAG="${2:?image tag required}"
PORT="${3:?web port required}"

export BACKEND_IMAGE="go2case-backend:${TAG}"
export FRONTEND_IMAGE="go2case-frontend:${TAG}"
export WEB_PORT="${PORT}"
export CORS_ORIGINS="http://localhost:${PORT}"
: "${POSTGRES_PASSWORD:?POSTGRES_PASSWORD is not set}"
: "${JWT_SECRET:?JWT_SECRET is not set}"

for image in "$BACKEND_IMAGE" "$FRONTEND_IMAGE"; do
  if ! docker image inspect "$image" >/dev/null 2>&1; then
    echo "ERROR: image $image not found. Run go2case-dev first to build it." >&2
    exit 1
  fi
done

echo "Deploying ${TAG} to ${ENV_NAME} on port ${PORT}"
cd "$(dirname "$0")/../.."
docker compose -p "go2case-${ENV_NAME}" -f deploy/docker-compose.yml up -d --remove-orphans --wait --wait-timeout 180
docker compose -p "go2case-${ENV_NAME}" -f deploy/docker-compose.yml ps
