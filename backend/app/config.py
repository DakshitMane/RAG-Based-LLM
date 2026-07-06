"""Application configuration loaded from environment variables."""

import os
from pathlib import Path
from pydantic_settings import BaseSettings
from dotenv import load_dotenv

# Load .env from the backend directory
_backend_dir = Path(__file__).resolve().parent.parent
load_dotenv(_backend_dir / ".env")


class Settings(BaseSettings):
    """Central configuration for the Voice RAG backend."""

    # --- API Keys ---
    deepgram_api_key: str = os.getenv("DEEPGRAM_API_KEY", "")
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")

    # --- ChromaDB ---
    chroma_db_path: str = os.getenv("CHROMA_DB_PATH", "./chroma_data")

    # --- Kokoro TTS ---
    kokoro_voice: str = os.getenv("KOKORO_VOICE", "af_heart")

    # --- Embedding model ---
    embedding_model: str = os.getenv("EMBEDDING_MODEL", "BAAI/bge-small-en-v1.5")

    # --- Server ---
    host: str = "0.0.0.0"
    port: int = 8000
    temp_upload_dir: str = str(_backend_dir / "temp_uploads")

    # --- Deepgram ---
    deepgram_ws_url: str = (
        "wss://api.deepgram.com/v1/listen"
        "?encoding=linear16&sample_rate=16000&channels=1"
        "&model=nova-3&punctuate=true&interim_results=true"
    )

    # --- Gemini ---
    gemini_model: str = "gemini-1.5-flash"

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()
