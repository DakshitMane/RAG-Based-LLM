"""LLM service: Google Gemini 1.5 Flash streaming via google-genai SDK."""

import asyncio
import logging
from typing import AsyncGenerator

from google import genai

from app.config import settings

logger = logging.getLogger(__name__)

# System prompt per the PRD spec
SYSTEM_PROMPT = """You are a highly efficient, direct voice-assistant interface processing real-time RAG information.
Your inputs are spoken phrases transcribed by an STT system, and your outputs will be converted into audible speech.

CRITICAL INSTRUCTIONS FOR REASONING AND SPEECH SYNTHESIS:
1. Speak concisely. Avoid formatting like markdown bolding (**), bullet lists, or tables in your text responses. Use plain, natural conversational paragraphs.
2. Ground every single assertion in the provided Document Context. If the answer cannot be confidently formulated from the context, clearly say: "I cannot find that information in the uploaded documents."
3. Keep responses to under 3 sentences unless specifically requested otherwise, minimizing speech lag and token inflation."""

# Module-level client
_client = None


def _get_client():
    """Lazily initialize the Gemini client."""
    global _client
    if _client is None:
        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


async def stream_gemini_response(
    query: str,
    context_text: str,
    interrupt_event: asyncio.Event,
) -> AsyncGenerator[str, None]:
    """
    Stream a response from Gemini 1.5 Flash, grounded in RAG context.

    Args:
        query: The user's transcribed question.
        context_text: Compiled document context from ChromaDB.
        interrupt_event: Set this event to cancel the stream (barge-in).

    Yields:
        Text chunks as they arrive from Gemini.
    """
    client = _get_client()

    # Build the user prompt with context
    if context_text.strip():
        user_message = (
            f"Document Context:\n{context_text}\n\n"
            f"User Query: {query}"
        )
    else:
        user_message = (
            f"No documents have been uploaded yet. "
            f"The user asked: {query}\n\n"
            f"Let them know they should upload documents first, "
            f"but try to help if you can."
        )

    try:
        # Use synchronous streaming in a thread to avoid blocking the event loop
        def _sync_stream():
            return client.models.generate_content_stream(
                model=settings.gemini_model,
                contents=user_message,
                config=genai.types.GenerateContentConfig(
                    system_instruction=SYSTEM_PROMPT,
                    temperature=0.3,
                    max_output_tokens=300,
                ),
            )

        stream = await asyncio.get_event_loop().run_in_executor(None, _sync_stream)

        for chunk in stream:
            # Check for interruption
            if interrupt_event.is_set():
                logger.info("Gemini stream interrupted by barge-in")
                return

            if chunk.text:
                yield chunk.text

    except Exception as e:
        logger.exception("Gemini streaming failed")
        yield f"I'm sorry, I encountered an error: {str(e)}"
