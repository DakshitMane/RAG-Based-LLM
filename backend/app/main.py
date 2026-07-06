"""Main entry point for the FastAPI voice assistant backend."""

import os
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.routers import upload, voice
from app.services.ingestion import get_chroma_collection

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
    handlers=[logging.StreamHandler()],
)
logger = logging.getLogger(__name__)

# Initialize FastAPI application
app = FastAPI(
    title="Multimodal Voice RAG Assistant",
    description="Backend service processing document ingestion and real-time voice conversations using Docling, ChromaDB, Deepgram, Gemini 1.5 Flash, and Kokoro-82M.",
    version="1.0.0",
)

# Configure CORS to allow Next.js local frontend communication
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("startup")
async def startup_event():
    """Startup initialization tasks."""
    logger.info("Initializing Voice RAG services...")

    # Ensure local temp directories exist
    os.makedirs(settings.temp_upload_dir, exist_ok=True)

    try:
        # Pre-initialize and verify the ChromaDB connection
        collection = get_chroma_collection()
        logger.info(
            "ChromaDB connection verified (%d documents currently indexed)",
            collection.count(),
        )
    except Exception as e:
        logger.error("Failed to connect to ChromaDB on startup: %s", e)

    # Note: SentenceTransformers and Kokoro models will lazy-load on their first invoke
    logger.info("Service startup initialization complete. Ready for requests.")


@app.get("/")
def read_root():
    """API healthcheck endpoint."""
    return {
        "status": "healthy",
        "service": "Voice RAG Backend",
        "config": {
            "embedding_model": settings.embedding_model,
            "kokoro_voice": settings.kokoro_voice,
            "gemini_model": settings.gemini_model,
        },
    }


# Include endpoint routers
app.include_router(upload.router)
app.include_router(voice.router)
