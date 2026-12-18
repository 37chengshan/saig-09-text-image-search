FROM python:3.12-slim
WORKDIR /app
RUN apt-get update && apt-get install -y --no-install-recommends curl libglib2.0-0 && rm -rf /var/lib/apt/lists/*
COPY requirements.txt ./
RUN pip install --no-cache-dir --extra-index-url https://download.pytorch.org/whl/cpu -r requirements.txt
COPY app.py engine.py tiny_encoder.py regions.py detect.py ./
COPY static ./static
COPY fixtures ./fixtures
COPY models/tiny_siglip_student.pt ./models/tiny_siglip_student.pt
ENV HF_HUB_OFFLINE=1 TRANSFORMERS_OFFLINE=1 PORT=3146 USE_LARGE_SIGLIP=0
EXPOSE 3146
HEALTHCHECK --interval=20s --timeout=5s CMD curl -fsS http://127.0.0.1:3146/health || exit 1
CMD ["python", "app.py"]
