"""Text-to-Speech service: Kokoro-82M local inference with streaming."""

import asyncio
import io
import logging
import re
from typing import AsyncGenerator, Optional

import numpy as np
import soundfile as sf

from app.config import settings

logger = logging.getLogger(__name__)

# Module-level pipeline (lazy-loaded)
_pipeline = None


def _get_pipeline():
    """Lazily initialize the Kokoro TTS pipeline."""
    global _pipeline
    if _pipeline is None:
        logger.info("Loading Kokoro-82M TTS pipeline...")
        from kokoro import KPipeline
        _pipeline = KPipeline(lang_code="a")  # American English
        logger.info("Kokoro-82M loaded successfully")
    return _pipeline


def _split_into_sentences(text: str) -> list[str]:
    """Split text into sentences for incremental TTS."""
    # Split on sentence-ending punctuation followed by space or end
    sentences = re.split(r'(?<=[.!?])\s+', text.strip())
    return [s.strip() for s in sentences if s.strip()]


async def synthesize_speech_streaming(
    text: str,
    interrupt_event: asyncio.Event,
) -> AsyncGenerator[bytes, None]:
    """
    Convert text to speech using Kokoro-82M, yielding PCM audio chunks.

    The audio is 24kHz, 16-bit signed integer PCM (little-endian).
    Each chunk corresponds to roughly one sentence.

    Args:
        text: The text to synthesize.
        interrupt_event: Set to abort synthesis (barge-in).

    Yields:
        bytes: Raw PCM audio data (int16, 24kHz, mono).
    """
    if not text.strip():
        return

    try:
        pipeline = _get_pipeline()
        voice = settings.kokoro_voice

        # Run the CPU-bound TTS in a thread pool to avoid blocking the event loop
        loop = asyncio.get_event_loop()

        def _generate():
            """Run Kokoro pipeline synchronously (CPU-bound)."""
            return list(pipeline(text, voice=voice))

        results = await loop.run_in_executor(None, _generate)

        for _gs, _ps, audio_samples in results:
            # Check for interrupt before yielding each chunk
            if interrupt_event.is_set():
                logger.info("TTS interrupted by barge-in")
                return

            if audio_samples is not None and len(audio_samples) > 0:
                # Convert float32 audio to int16 PCM bytes
                # Kokoro outputs float32 in [-1, 1] range at 24kHz
                audio_int16 = (audio_samples * 32767).astype(np.int16)
                pcm_bytes = audio_int16.tobytes()
                yield pcm_bytes

    except Exception as e:
        logger.exception("Kokoro TTS synthesis failed")


async def synthesize_sentence(
    sentence: str,
    interrupt_event: asyncio.Event,
) -> Optional[bytes]:
    """
    Synthesize a single sentence and return the full PCM audio.
    Returns None if interrupted or on error.
    """
    chunks = []
    async for chunk in synthesize_speech_streaming(sentence, interrupt_event):
        chunks.append(chunk)

    if chunks and not interrupt_event.is_set():
        return b"".join(chunks)
    return None


# ── Constants for the frontend to know the audio format ──────

TTS_SAMPLE_RATE = 24000
TTS_CHANNELS = 1
TTS_BIT_DEPTH = 16
