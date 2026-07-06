"""Document ingestion service: Docling parsing + ChromaDB vector storage."""

import os
import uuid
import logging
from pathlib import Path
from typing import Optional

import chromadb
from chromadb.utils import embedding_functions

from app.config import settings

logger = logging.getLogger(__name__)

# ── Module-level singletons (initialized on first use) ───────

_chroma_client: Optional[chromadb.PersistentClient] = None
_collection = None
_embedding_fn = None


def _get_embedding_fn():
    """Lazily initialize the sentence-transformer embedding function."""
    global _embedding_fn
    if _embedding_fn is None:
        logger.info("Loading embedding model: %s", settings.embedding_model)
        _embedding_fn = embedding_functions.SentenceTransformerEmbeddingFunction(
            model_name=settings.embedding_model,
        )
    return _embedding_fn


def get_chroma_collection():
    """Get or create the ChromaDB collection with cosine similarity."""
    global _chroma_client, _collection
    if _collection is None:
        os.makedirs(settings.chroma_db_path, exist_ok=True)
        _chroma_client = chromadb.PersistentClient(path=settings.chroma_db_path)
        _collection = _chroma_client.get_or_create_collection(
            name="documents",
            embedding_function=_get_embedding_fn(),
            metadata={"hnsw:space": "cosine"},
        )
        logger.info(
            "ChromaDB collection 'documents' ready (%d existing chunks)",
            _collection.count(),
        )
    return _collection


# ── Chunking ─────────────────────────────────────────────────

def _chunk_text(text: str, max_chars: int = 1500, overlap_chars: int = 200) -> list[str]:
    """
    Split text into chunks at paragraph boundaries, respecting max size
    with overlap for context continuity.
    """
    paragraphs = text.split("\n\n")
    chunks: list[str] = []
    current_chunk = ""

    for para in paragraphs:
        para = para.strip()
        if not para:
            continue

        # If adding this paragraph would exceed max, finalize current chunk
        if current_chunk and len(current_chunk) + len(para) + 2 > max_chars:
            chunks.append(current_chunk.strip())
            # Start new chunk with overlap from the end of the previous
            overlap_text = current_chunk[-overlap_chars:] if len(current_chunk) > overlap_chars else current_chunk
            current_chunk = overlap_text + "\n\n" + para
        else:
            current_chunk = current_chunk + "\n\n" + para if current_chunk else para

    # Don't forget the last chunk
    if current_chunk.strip():
        chunks.append(current_chunk.strip())

    return chunks if chunks else [text.strip()]


# ── Document Processing ─────────────────────────────────────

async def process_document(filepath: str, filename: str) -> dict:
    """
    Parse a document with Docling, chunk it, and store in ChromaDB.
    
    Returns:
        dict with file_id, filename, chunk_count, status
    """
    file_id = str(uuid.uuid4())

    try:
        # Step 1: Parse with Docling
        logger.info("Parsing document: %s", filename)
        from docling.document_converter import DocumentConverter

        converter = DocumentConverter()
        result = converter.convert(filepath)
        markdown_text = result.document.export_to_markdown()

        if not markdown_text or not markdown_text.strip():
            return {
                "file_id": file_id,
                "filename": filename,
                "chunk_count": 0,
                "status": "error",
                "message": "Document produced no extractable text.",
            }

        logger.info("Extracted %d characters from %s", len(markdown_text), filename)

        # Step 2: Chunk the markdown
        chunks = _chunk_text(markdown_text)
        logger.info("Split into %d chunks", len(chunks))

        # Step 3: Store in ChromaDB
        collection = get_chroma_collection()
        chunk_ids = [f"{file_id}_chunk_{i}" for i in range(len(chunks))]
        metadatas = [
            {
                "file_id": file_id,
                "filename": filename,
                "chunk_index": i,
                "total_chunks": len(chunks),
            }
            for i in range(len(chunks))
        ]

        # ChromaDB handles embedding automatically via the collection's embedding_function
        collection.add(
            documents=chunks,
            ids=chunk_ids,
            metadatas=metadatas,
        )

        logger.info("Stored %d chunks in ChromaDB for %s", len(chunks), filename)

        return {
            "file_id": file_id,
            "filename": filename,
            "chunk_count": len(chunks),
            "status": "complete",
            "message": f"Successfully indexed {len(chunks)} chunks.",
        }

    except Exception as e:
        logger.exception("Failed to process document %s", filename)
        return {
            "file_id": file_id,
            "filename": filename,
            "chunk_count": 0,
            "status": "error",
            "message": str(e),
        }
    finally:
        # Clean up the temp file
        try:
            os.remove(filepath)
        except OSError:
            pass


def get_indexed_files() -> list[dict]:
    """Return a summary of all indexed files from ChromaDB metadata."""
    try:
        collection = get_chroma_collection()
        all_data = collection.get(include=["metadatas"])

        # Group by file_id
        files: dict[str, dict] = {}
        for meta in all_data.get("metadatas", []):
            fid = meta.get("file_id", "unknown")
            if fid not in files:
                files[fid] = {
                    "file_id": fid,
                    "filename": meta.get("filename", "unknown"),
                    "chunk_count": 0,
                    "status": "complete",
                }
            files[fid]["chunk_count"] += 1

        return list(files.values())
    except Exception:
        return []


def delete_file_chunks(file_id: str) -> bool:
    """Delete all chunks belonging to a specific file."""
    try:
        collection = get_chroma_collection()
        all_data = collection.get(include=["metadatas"])
        ids_to_delete = [
            doc_id
            for doc_id, meta in zip(all_data["ids"], all_data["metadatas"])
            if meta.get("file_id") == file_id
        ]
        if ids_to_delete:
            collection.delete(ids=ids_to_delete)
            logger.info("Deleted %d chunks for file %s", len(ids_to_delete), file_id)
        return True
    except Exception:
        logger.exception("Failed to delete chunks for file %s", file_id)
        return False
