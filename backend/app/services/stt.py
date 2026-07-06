"""Speech-to-Text service: Deepgram Nova-3 WebSocket proxy."""

import asyncio
import json
import logging
from typing import Optional, Callable, Awaitable

import websockets

from app.config import settings

logger = logging.getLogger(__name__)


class DeepgramSTTSession:
    """
    Manages a live WebSocket connection to Deepgram Nova-3.
    
    Forwards raw PCM audio and yields transcription results.
    """

    def __init__(self, on_transcript: Callable[[str, bool], Awaitable[None]]):
        """
        Args:
            on_transcript: Async callback invoked with (text, is_final) on each result.
        """
        self.on_transcript = on_transcript
        self._ws: Optional[websockets.WebSocketClientProtocol] = None
        self._receive_task: Optional[asyncio.Task] = None
        self._running = False

    async def connect(self):
        """Open the WebSocket connection to Deepgram."""
        if self._running:
            return

        headers = {"Authorization": f"Token {settings.deepgram_api_key}"}

        try:
            self._ws = await websockets.connect(
                settings.deepgram_ws_url,
                additional_headers=headers,
                ping_interval=20,
                ping_timeout=10,
            )
            self._running = True
            self._receive_task = asyncio.create_task(self._receive_loop())
            logger.info("Connected to Deepgram Nova-3")
        except Exception as e:
            logger.exception("Failed to connect to Deepgram")
            raise

    async def send_audio(self, audio_bytes: bytes):
        """Forward raw PCM audio bytes to Deepgram."""
        if self._ws and self._running:
            try:
                await self._ws.send(audio_bytes)
            except Exception:
                logger.warning("Failed to send audio to Deepgram")

    async def _receive_loop(self):
        """Listen for transcription results from Deepgram."""
        try:
            async for message in self._ws:
                try:
                    data = json.loads(message)
                    
                    # Check for transcript results
                    if data.get("type") == "Results":
                        channel = data.get("channel", {})
                        alternatives = channel.get("alternatives", [])
                        if alternatives:
                            transcript = alternatives[0].get("transcript", "")
                            is_final = data.get("is_final", False)

                            if transcript.strip():
                                await self.on_transcript(transcript.strip(), is_final)

                except json.JSONDecodeError:
                    logger.warning("Non-JSON message from Deepgram")
                except Exception as e:
                    logger.warning("Error processing Deepgram message: %s", e)

        except websockets.ConnectionClosed:
            logger.info("Deepgram connection closed")
        except Exception as e:
            logger.exception("Deepgram receive loop error")
        finally:
            self._running = False

    async def close(self):
        """Gracefully close the Deepgram connection."""
        self._running = False
        if self._ws:
            try:
                # Send close message per Deepgram protocol
                await self._ws.send(json.dumps({"type": "CloseStream"}))
                await self._ws.close()
            except Exception:
                pass
            self._ws = None

        if self._receive_task and not self._receive_task.done():
            self._receive_task.cancel()
            try:
                await self._receive_task
            except asyncio.CancelledError:
                pass

        logger.info("Deepgram session closed")

    @property
    def is_connected(self) -> bool:
        return self._running and self._ws is not None
