"""RAG retrieval service: queries ChromaDB for relevant document chunks."""

import logging
from app.services.ingestion import get_chroma_collection

logger = logging.getLogger(__name__)


async def retrieve_context(query: str, n_results: int = 3) -> dict:
    """
    Query the vector store for the most relevant document chunks.

    Args:
        query: The user's transcribed question.
        n_results: Number of top results to retrieve.

    Returns:
        dict with 'results' (list of chunk dicts) and 'context_text' (compiled string).
    """
    try:
        collection = get_chroma_collection()

        if collection.count() == 0:
            logger.warning("ChromaDB collection is empty — no documents indexed.")
            return {
                "results": [],
                "context_text": "",
                "query": query,
            }

        # ChromaDB will embed the query using the same embedding function
        results = collection.query(
            query_texts=[query],
            n_results=min(n_results, collection.count()),
            include=["documents", "metadatas", "distances"],
        )

        retrieved = []
        context_parts = []

        for i in range(len(results["ids"][0])):
            doc_text = results["documents"][0][i]
            metadata = results["metadatas"][0][i]
            distance = results["distances"][0][i]

            retrieved.append({
                "text": doc_text,
                "source_file": metadata.get("filename", "unknown"),
                "chunk_index": metadata.get("chunk_index", 0),
                "distance": distance,
            })

            source = metadata.get("filename", "unknown")
            context_parts.append(
                f"[Source: {source}, Chunk {metadata.get('chunk_index', '?')}]\n{doc_text}"
            )

        context_text = "\n\n---\n\n".join(context_parts)

        logger.info(
            "Retrieved %d chunks for query (best distance: %.4f)",
            len(retrieved),
            retrieved[0]["distance"] if retrieved else -1,
        )

        return {
            "results": retrieved,
            "context_text": context_text,
            "query": query,
        }

    except Exception as e:
        logger.exception("Retrieval failed for query: %s", query)
        return {
            "results": [],
            "context_text": "",
            "query": query,
        }
