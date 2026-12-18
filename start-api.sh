#!/bin/bash
# Start the Laravel API on port 8010 with 4 PHP workers.
# Works with any PHP >= 8.3 on PATH; falls back to the bundled sandbox PHP when present.
if [ -x /home/user/.local/bin/php ]; then
  export LD_LIBRARY_PATH=/home/user/.local/phpdeb/usr/lib/x86_64-linux-gnu:$LD_LIBRARY_PATH
  export PATH=/home/user/.local/bin:$PATH
fi
export PHP_CLI_SERVER_WORKERS=4
cd "$(dirname "$0")/backend"
exec php -S 0.0.0.0:8010 -t public
