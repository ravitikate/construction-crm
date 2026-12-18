#!/bin/bash
# Start the Next.js frontend in production mode on port 3000 (proxies /api/* to Laravel :8010).
# First build once:  cd frontend && npm install && npm run build
if [ -x /home/user/.local/bin/php ]; then export PATH=/home/user/.local/bin:$PATH; fi
export API_URL=${API_URL:-http://127.0.0.1:8010}
cd "$(dirname "$0")/frontend"
exec npx next start -p 3000 -H 0.0.0.0
