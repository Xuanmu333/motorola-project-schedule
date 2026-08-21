#!/bin/bash
# 部署 PDC Program Management 到 Cloud Run
# 用法:  bash scripts/deploy.sh
# 前置: 已登录 gcloud(scripts/gcloud-auth.sh),环境变量在 scripts/deploy.env 或下方修改
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
GCLOUD="$ROOT/../.tools/bin/gcloud"

SERVICE="${SERVICE:-pdc-program-management}"
REGION="${REGION:-asia-east1}"
SA="${SA:-pdc-digital-system@pdc-digital-system.iam.gserviceaccount.com}"

# 必填环境变量(优先读 scripts/deploy.env)
if [ -f "$ROOT/scripts/deploy.env" ]; then
  # shellcheck disable=SC1091
  set -a && source "$ROOT/scripts/deploy.env" && set +a
fi
ROADMAP_SPREADSHEET_ID="${ROADMAP_SPREADSHEET_ID:-${SPREADSHEET_ID:-}}"
SCHEDULE_SPREADSHEET_ID="${SCHEDULE_SPREADSHEET_ID:-${SPREADSHEET_ID:-}}"
: "${ROADMAP_SPREADSHEET_ID:?ROADMAP_SPREADSHEET_ID 未设置}"
: "${SCHEDULE_SPREADSHEET_ID:?SCHEDULE_SPREADSHEET_ID 未设置}"
: "${ACCESS_REQUESTS_SPREADSHEET_ID:?ACCESS_REQUESTS_SPREADSHEET_ID 未设置}"
: "${AUTH_SECRET:?AUTH_SECRET 未设置}"
: "${GOOGLE_CLIENT_ID:?GOOGLE_CLIENT_ID 未设置}"
: "${GOOGLE_CLIENT_SECRET:?GOOGLE_CLIENT_SECRET 未设置}"
: "${AUTH_URL:?AUTH_URL 未设置(部署后的 https 域名)}"

echo "==> 部署 $SERVICE 到 $REGION (服务账号: $SA)"
cd "$ROOT"
"$GCLOUD" run deploy "$SERVICE" \
  --source . \
  --region "$REGION" \
  --allow-unauthenticated \
  --service-account "$SA" \
  --set-env-vars \
    ROADMAP_SPREADSHEET_ID="$ROADMAP_SPREADSHEET_ID",\
SCHEDULE_SPREADSHEET_ID="$SCHEDULE_SPREADSHEET_ID",\
ACCESS_REQUESTS_SPREADSHEET_ID="$ACCESS_REQUESTS_SPREADSHEET_ID",\
AUTH_URL="$AUTH_URL",\
GOOGLE_CLIENT_ID="$GOOGLE_CLIENT_ID",\
GOOGLE_CLIENT_SECRET="$GOOGLE_CLIENT_SECRET",\
EDITOR_EMAILS="${EDITOR_EMAILS:-}"

echo ""
echo "✅ 部署完成。请在 Google Cloud Console 的 OAuth Client 中添加回调地址:"
echo "   https://$SERVICE-...-${REGION}.run.app/api/auth/callback/google"
