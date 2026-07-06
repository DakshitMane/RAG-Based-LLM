/**
 * AudioWorkletProcessor that runs in the browser's audio-rendering thread.
 * Captures microphone audio and forwards the raw Float32 samples to the main UI thread.
 */
class AudioRecorderProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.bufferSize = 2048;
    this.buffer = new Float32Array(this.bufferSize);
    this.bufferIndex = 0;
  }

  process(inputs, outputs, parameters) {
    const input = inputs[0]; // Input stream
    
    if (input && input.length > 0) {
      const channelData = input[0]; // First audio channel (mono)
      
      for (let i = 0; i < channelData.length; i++) {
        this.buffer[this.bufferIndex++] = channelData[i];
        
        // When the buffer is full, post the float array to the main thread
        if (this.bufferIndex >= this.bufferSize) {
          // Send a copy of the buffer
          this.port.postMessage(this.buffer.slice(0));
          this.bufferIndex = 0;
        }
      }
    }
    
    // Keep processor alive
    return true;
  }
}

registerProcessor('audio-recorder-processor', AudioRecorderProcessor);
