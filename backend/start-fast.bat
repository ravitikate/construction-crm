@echo off
title Visioner One API (OPcache Fast Mode - Port 8010)
echo Starting Laravel API on http://127.0.0.1:8010 with OPcache enabled...
php -d zend_extension=opcache -d opcache.enable=1 -d opcache.enable_cli=1 -d opcache.memory_consumption=128 -d opcache.max_accelerated_files=10000 -S 127.0.0.1:8010 -t public vendor\laravel\framework\src\Illuminate\Foundation\resources\server.php
