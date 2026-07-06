"""Pydantic models (schemas) for API requests and responses."""

from pydantic import BaseModel
from typing import Optional
from enum import Enum


# ── File Upload ──────────────────────────────────────────────

class UploadResponse(BaseModel):
    """Response returned after a file upload."""
    file_id: str
    filename: str
    status: str  # "processing" | "complete" | "error"
    chunk_count: int = 0
    message: str = ""


class FileInfo(BaseModel):
    """Metadata about an uploaded and indexed file."""
    file_id: str
    filename: str
    size_bytes: int
    chunk_count: int
    status: str


# ── WebSocket Messages ───────────────────────────────────────

class WSControlAction(str, Enum):
    START = "START"
    STOP = "STOP"
    INTERRUPT = "INTERRUPT"


class WSControlMessage(BaseModel):
    """Control message sent by the client over the voice WebSocket."""
    type: str = "control"
    action: WSControlAction


class WSTranscriptMessage(BaseModel):
    """Transcript message sent to the client."""
    type: str = "transcript"
    role: str  # "user" | "assistant"
    text: str
    is_final: bool = True


class WSStatusMessage(BaseModel):
    """Status update sent to the client."""
    type: str = "status"
    state: str  # "listening" | "processing" | "speaking" | "idle"


# ── RAG Context ──────────────────────────────────────────────

class RetrievalResult(BaseModel):
    """A single chunk retrieved from the vector store."""
    text: str
    source_file: str
    chunk_index: int
    distance: float


class RAGContext(BaseModel):
    """Compiled RAG context for the LLM."""
    query: str
    results: list[RetrievalResult]
    context_text: str
