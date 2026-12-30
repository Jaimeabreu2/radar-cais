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
CMD ["python", "agente_editais_cais.py", "--web", "--host", "0.0.0.0", "--porta", "8080", "--no-browser"]
