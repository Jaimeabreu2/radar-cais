# Radar CAIS — Container único (Frontend estático + Backend Python/SQLite)
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    TZ=America/Fortaleza

WORKDIR /app

# Instala dependências Python
COPY requirements.txt .
RUN pip install --no-cache-dir --upgrade pip \
    && pip install --no-cache-dir -r requirements.txt

# Copia aplicação, frontend estático e base inicial
COPY . .

EXPOSE 8080

# Sobe o painel web + API REST na porta 8080 (aceitando conexões do proxy/EC2)
# LEMBRETES DE PRODUÇÃO NA EC2 (não alterar comportamento padrão):
# 1. Volume persistente: montar volume para preservar SQLite (radar_cais.db) e historico_editais.json entre deploys.
# 2. Cron/Agendamento: executar diariamente às 08h00 BRT (--ciclo auto) e às segundas (--resumo-semanal).
# 3. Virada de chave: após confirmar e-mail pela EC2, ativar RADAR_URL_PUBLICA e desligar schedule no GitHub Actions.
CMD ["python", "agente_editais_cais.py", "--web", "--host", "0.0.0.0", "--porta", "8080", "--no-browser"]
