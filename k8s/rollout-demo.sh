#!/usr/bin/env bash
set -euo pipefail

# Demonstrates zero-downtime rolling update and instant rollback on a local
# kind/minikube/k3d cluster. Run after applying k8s/overlays/staging.

NAMESPACE="${NAMESPACE:-devops-task}"
DEPLOYMENT="${DEPLOYMENT:-devops-task-app}"
NEW_IMAGE="${1:-devops-task-service:1.1.0}"

echo "=== Current rollout state ==="
kubectl -n "${NAMESPACE}" get pods -l app.kubernetes.io/name=devops-task-app -o wide
kubectl -n "${NAMESPACE}" rollout history "deployment/${DEPLOYMENT}"

echo ""
echo "=== Triggering zero-downtime rolling update to ${NEW_IMAGE} ==="
kubectl -n "${NAMESPACE}" set image "deployment/${DEPLOYMENT}" "app=${NEW_IMAGE}"
kubectl -n "${NAMESPACE}" rollout status "deployment/${DEPLOYMENT}" --timeout=120s

echo ""
echo "=== Updated rollout history ==="
kubectl -n "${NAMESPACE}" rollout history "deployment/${DEPLOYMENT}"

echo ""
echo "=== Rolling back to previous revision ==="
kubectl -n "${NAMESPACE}" rollout undo "deployment/${DEPLOYMENT}"
kubectl -n "${NAMESPACE}" rollout status "deployment/${DEPLOYMENT}" --timeout=120s

echo ""
echo "=== Final pod state ==="
kubectl -n "${NAMESPACE}" get pods -l app.kubernetes.io/name=devops-task-app -o wide
