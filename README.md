# 🎙️ VoiceRAG — Local Multimodal RAG Assistant

An open-source, cost-free, real-time Voice RAG (Retrieval-Augmented Generation) Chatbot. Drop documents of any format (PDF, DOCX, XLSX, CSV, TXT) to parse them locally, index them in a local vector database, and have a natural, interruptible, hands-free conversation with a low-latency voice agent.

## ✨ Features

- **📂 Free Local Document Ingestion**: Parse text and complex data tables directly on your CPU using IBM Docling.
- **⚡ Real-Time Voice Conversations**: Low-latency, bidirectional WebSocket connection streaming 16kHz audio up and 24kHz audio down.
- **🛑 Automatic Barge-In Interruption**: Whenever you speak, the assistant immediately cuts off playback, flushes its audio buffers, and processes your new statement.
- **🧠 Grounded Intelligence**: Gemini 1.5 Flash generates answers grounded strictly in your documents' RAG context.
- **🗣️ Local Speech Synthesis**: Converts text output to audio instantly using Kokoro-82M model weights running locally.

---

## 🛠️ System Prerequisites

Before running the application, make sure you have:
1. **Python 3.11+** installed.
2. **Node.js 18+** installed.
3. **espeak-ng** (System dependency for Kokoro phonemizer):
   - **Windows**: Download and run the installer from the [espeak-ng release page](https://github.com/espeak-ng/espeak-ng/releases). Add the path `C:\Program Files\eSpeak NG` to your system environment variables.
   - **Linux**: Run `sudo apt-get install espeak-ng`.
   - **macOS**: Run `brew install espeak`.

---

## 🚀 Setup & Launch

### 1. Backend Configuration

Navigate to the `backend/` directory:
```bash
cd backend
```

Create a `.env` file based on `.env.example` and fill in your API keys:
```env
DEEPGRAM_API_KEY=your_deepgram_api_key
GEMINI_API_KEY=your_google_gemini_api_key
CHROMA_DB_PATH=./chroma_data
KOKORO_VOICE=af_heart
EMBEDDING_MODEL=BAAI/bge-small-en-v1.5
```

Install dependencies:
```bash
pip install -r requirements.txt
```

Launch the FastAPI backend server:
```bash
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

---

### 2. Frontend Configuration

Navigate to the `frontend/` directory:
```bash
cd ../frontend
```

Install packages:
```bash
npm install
```

Start the Next.js development server:
```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser to start talking.

---

## 📐 Architecture Diagram

```
┌────────────────────────┐            ┌───────────────────────┐
│  Next.js 14 Dashboard  │ ◄────────► │    FastAPI Backend    │
└───────────┬────────────┘  WebSockets└───────────┬───────────┘
            │ (PCM audio &                        │
            │  transcripts)                       │ (Chroma DB RAG,
            ▼                                     ▼  Gemini Flash LLM,
      AudioWorklet                             Kokoro-82M TTS,
  (Capture Float32 Mic)                       Deepgram Nova-3 STT)
```
