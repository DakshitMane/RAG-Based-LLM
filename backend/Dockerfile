FROM python:3.12-slim

# Install system dependencies
RUN apt-get update && apt-get install -y \
    build-essential \
    espeak-ng \
    libsndfile1 \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Copy requirements
COPY requirements.txt .

# Install all packages except torch-related ones
RUN pip install --no-cache-dir --timeout 3000 \
    fastapi[all] \
    uvicorn[standard] \
    python-dotenv \
    python-multipart \
    pydantic-settings \
    chromadb \
    sentence-transformers \
    google-genai \
    soundfile \
    websockets \
    aiofiles \
    docling

# Install CPU-only PyTorch (NO GPU, NO CUDA, NO PROBLEMS!)
RUN pip install --no-cache-dir --timeout 3000 \
    torch torchvision torchaudio \
    --index-url https://download.pytorch.org/whl/cpu

COPY . .

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]