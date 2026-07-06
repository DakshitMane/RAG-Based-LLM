"""Router handling file uploads and document indexing."""

import os
import shutil
import logging
from fastapi import APIRouter, UploadFile, File, HTTPException
from app.models.schemas import UploadResponse, FileInfo
from app.services.ingestion import process_document, get_indexed_files, delete_file_chunks
from app.config import settings

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/upload", tags=["upload"])


@router.post("", response_model=UploadResponse)
async def upload_file(file: UploadFile = File(...)):
    """
    Upload a document (PDF, DOCX, XLSX, CSV, TXT) and index it in ChromaDB.
    Runs the extraction and vector indexing synchronously for immediate feedback.
    """
    # Verify file extension
    ext = os.path.splitext(file.filename)[1].lower()
    allowed_exts = {".pdf", ".docx", ".xlsx", ".csv", ".txt"}
    if ext not in allowed_exts:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext}'. Allowed formats: PDF, DOCX, XLSX, CSV, TXT",
        )

    # Ensure temp upload directory exists
    os.makedirs(settings.temp_upload_dir, exist_ok=True)
    temp_file_path = os.path.join(settings.temp_upload_dir, file.filename)

    try:
        # Save uploaded file to local temp disk
        with open(temp_file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)

        logger.info("Saved temporary file: %s", temp_file_path)

        # Process and index the document
        result = await process_document(temp_file_path, file.filename)
        
        if result["status"] == "error":
            raise HTTPException(status_code=500, detail=result.get("message", "Ingestion failed"))

        return UploadResponse(
            file_id=result["file_id"],
            filename=result["filename"],
            status=result["status"],
            chunk_count=result["chunk_count"],
            message=result.get("message", ""),
        )

    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Upload processing error")
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        # Guarantee cleanup of temp file if it still exists
        if os.path.exists(temp_file_path):
            try:
                os.remove(temp_file_path)
            except OSError:
                pass


@router.get("/files", response_model=list[FileInfo])
async def list_files():
    """Retrieve metadata about all indexed files."""
    try:
        files = get_indexed_files()
        # Map raw file dictionary to FileInfo schema
        return [
            FileInfo(
                file_id=f["file_id"],
                filename=f["filename"],
                size_bytes=0,  # File size on disk is not stored in ChromaDB
                chunk_count=f["chunk_count"],
                status=f["status"],
            )
            for f in files
        ]
    except Exception as e:
        logger.exception("Failed to list indexed files")
        raise HTTPException(status_code=500, detail=str(e))


@router.delete("/files/{file_id}")
async def delete_file(file_id: str):
    """Delete a document and all its indexed chunks from ChromaDB."""
    success = delete_file_chunks(file_id)
    if not success:
        raise HTTPException(status_code=500, detail="Failed to delete document from index")
    return {"status": "success", "message": f"Successfully deleted file {file_id}"}
