#!/usr/bin/env bash
# Worker para tick/health/insights/warmup — NÃO compete com publish.
# Railway: 1 réplica, CELERY_CONCURRENCY=2–4.
# -B = Celery Beat embutido (agenda tick a cada N seg). Sem serviço beat separado, automações não rodam.
# A fila beat (tick das automações) tem worker próprio: se health/default lotarem as vagas,
# o tick não pode esperar atrás deles — ele expira em 120s e nenhuma automação dispara.
set -euo pipefail
export APP_ROLE="${APP_ROLE:-worker-misc}"

celery -A celery_app.config:celery_app worker \
  -Q beat \
  -n "tick@%h" \
  -l info \
  --concurrency 2 &
TICK_PID=$!

celery -A celery_app.config:celery_app worker \
  -B \
  -Q health,default \
  -n "misc@%h" \
  -l info \
  --concurrency "${CELERY_CONCURRENCY:-4}" &
MISC_PID=$!
trap 'kill -TERM "$TICK_PID" "$MISC_PID" 2>/dev/null || true' TERM INT

# Se qualquer um cair, o container reinicia (Railway) em vez de seguir sem tick.
wait -n
exit 1
