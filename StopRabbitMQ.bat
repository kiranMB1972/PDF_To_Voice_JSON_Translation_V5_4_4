@echo off
cd /d "%~dp0"
docker compose -f docker-compose.rabbitmq.yml down
echo RabbitMQ stopped ^(queued jobs are kept in the Docker volume^).
pause
