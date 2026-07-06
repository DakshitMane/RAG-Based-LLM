"""WebSocket router managing the real-time voice conversational loop."""

import asyncio
import json
import logging
from typing import Optional

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.models.schemas import WSControlAction
from app.services.stt import DeepgramSTTSession
from app.services.retrieval import retrieve_context
from app.services.llm import stream_gemini_response
from app.services.tts import synthesize_speech_streaming

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/voice", tags=["voice"])


class VoiceSession:
    """Manages the lifecycle and concurrency of a single active voice session."""

    def __init__(self, websocket: WebSocket):
        self.websocket = websocket
        self.stt_session: Optional[DeepgramSTTSession] = None
        
        # Concurrency primitives
        self.audio_out_queue: asyncio.Queue[bytes] = asyncio.Queue()
        self.interrupt_event = asyncio.Event()
        self.active_response_task: Optional[asyncio.Task] = None
        
        # State tracking
        self.state = "idle"

    async def send_status(self, state: str):
        """Send a state update message to the client."""
        self.state = state
        try:
            await self.websocket.send_json({"type": "status", "state": state})
        except Exception:
            pass

    async def send_transcript(self, role: str, text: str, is_final: bool = True):
        """Send a text transcript to the client."""
        try:
            await self.websocket.send_json({
                "type": "transcript",
                "role": role,
                "text": text,
                "is_final": is_final
            })
        except Exception:
            pass

    async def start(self):
        """Initialize and start STT connection."""
        self.stt_session = DeepgramSTTSession(on_transcript=self.handle_user_transcript)
        await self.stt_session.connect()
        await self.send_status("listening")

    async def handle_user_transcript(self, text: str, is_final: bool):
        """Callback triggered when Deepgram yields transcription text."""
        # Always stream the current transcript segment back to frontend
        await self.send_transcript(role="user", text=text, is_final=is_final)

        # Only run RAG and synthesis when the user finishes their sentence
        if is_final:
            logger.info("User query finalized: %s", text)
            # Interrupt any active speaking before starting a new response
            await self.trigger_interrupt()
            
            # Start response generation in a non-blocking task
            self.active_response_task = asyncio.create_task(
                self.generate_and_synthesize_response(text)
            )

    async def trigger_interrupt(self):
        """Signal all generators to stop, flush remaining audio queues, and notify client."""
        logger.info("Interruption triggered: flushing audio queue and stopping generation")
        self.interrupt_event.set()
        
        # Cancel any running response tasks
        if self.active_response_task and not self.active_response_task.done():
            self.active_response_task.cancel()
            try:
                await self.active_response_task
            except asyncio.CancelledError:
                pass
            self.active_response_task = None

        # Empty the audio output queue
        while not self.audio_out_queue.empty():
            try:
                self.audio_out_queue.get_nowait()
                self.audio_out_queue.task_done()
            except asyncio.QueueEmpty:
                break

        # Reset the event and return to listening
        self.interrupt_event.clear()
        await self.send_status("listening")

    async def generate_and_synthesize_response(self, query: str):
        """Execute the RAG query, stream Gemini response, and stream Kokoro audio chunks."""
        try:
            await self.send_status("processing")
            
            # Step 1: Query local ChromaDB for RAG context
            rag_data = await retrieve_context(query)
            context_text = rag_data["context_text"]
            
            # Step 2: Stream Gemini response chunks
            await self.send_status("speaking")
            
            full_response_text = ""
            current_sentence = ""
            
            # Stream text tokens from Gemini
            async for text_chunk in stream_gemini_response(
                query, context_text, self.interrupt_event
            ):
                if self.interrupt_event.is_set():
                    break
                    
                full_response_text += text_chunk
                current_sentence += text_chunk
                
                # Send the partial text transcript to frontend
                await self.send_transcript(role="assistant", text=full_response_text, is_final=False)
                
                # Generate audio as soon as we have a full sentence to minimize TTS latency
                if any(p in text_chunk for p in (".", "?", "!", "\n")):
                    sentence_to_synth = current_sentence.strip()
                    current_sentence = ""
                    
                    if sentence_to_synth:
                        # Synthesize sentence and put PCM bytes into output queue
                        async for audio_chunk in synthesize_speech_streaming(
                            sentence_to_synth, self.interrupt_event
                        ):
                            if self.interrupt_event.is_set():
                                break
                            await self.audio_out_queue.put(audio_chunk)

            # Synthesize any trailing text not ending with punctuation
            if current_sentence.strip() and not self.interrupt_event.is_set():
                async for audio_chunk in synthesize_speech_streaming(
                    current_sentence.strip(), self.interrupt_event
                ):
                    await self.audio_out_queue.put(audio_chunk)

            # Mark final assistant transcript
            if not self.interrupt_event.is_set():
                await self.send_transcript(role="assistant", text=full_response_text, is_final=True)
                
            logger.info("Finished synthesizing full response")

        except asyncio.CancelledError:
            logger.info("Response generation cancelled")
        except Exception as e:
            logger.exception("Error generating RAG response")
            await self.send_transcript(
                role="assistant", 
                text="I encountered an issue generating the response.", 
                is_final=True
            )
        finally:
            # Done speaking, revert to listening
            if not self.interrupt_event.is_set():
                await self.send_status("listening")

    async def close(self):
        """Cleanup all resources."""
        if self.stt_session:
            await self.stt_session.close()
        await self.trigger_interrupt()


@router.websocket("")
async def voice_endpoint(websocket: WebSocket):
    """Bidirectional WebSocket endpoint for live voice conversations."""
    await websocket.accept()
    session = VoiceSession(websocket)
    logger.info("Voice WebSocket connection established")

    async def send_audio_loop():
        """Task dedicated to sending synthesized audio chunks to the client."""
        try:
            while True:
                audio_bytes = await session.audio_out_queue.get()
                try:
                    await websocket.send_bytes(audio_bytes)
                except Exception:
                    logger.warning("Failed to send audio bytes to client")
                finally:
                    session.audio_out_queue.task_done()
        except asyncio.CancelledError:
            pass
        except Exception as e:
            logger.error("Audio send loop error: %s", e)

    send_task = asyncio.create_task(send_audio_loop())

    try:
        # Start the voice session and STT proxy
        await session.start()

        while True:
            # Read messages from the client
            message = await websocket.receive()

            # Handle binary (audio PCM from client microphone)
            if "bytes" in message:
                audio_data = message["bytes"]
                if session.stt_session and session.stt_session.is_connected:
                    await session.stt_session.send_audio(audio_data)

            # Handle text (JSON control frames)
            elif "text" in message:
                try:
                    data = json.loads(message["text"])
                    msg_type = data.get("type")
                    
                    if msg_type == "control":
                        action = data.get("action")
                        
                        if action == WSControlAction.INTERRUPT:
                            await session.trigger_interrupt()
                        elif action == WSControlAction.START:
                            await session.start()
                        elif action == WSControlAction.STOP:
                            await session.close()
                            
                except json.JSONDecodeError:
                    logger.warning("Malformed JSON received from client")

    except WebSocketDisconnect:
        logger.info("Voice WebSocket disconnected by client")
    except Exception as e:
        logger.exception("Voice WebSocket connection error")
    finally:
        send_task.cancel()
        await session.close()
        try:
            await websocket.close()
        except Exception:
            pass
