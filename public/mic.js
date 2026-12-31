// Average native-rate input into 16 kHz mono frames, retaining fractional samples across blocks.
class Microphone extends AudioWorkletProcessor {
  constructor() {
    super();
    this.ratio = sampleRate / 16000;
    this.room = this.ratio;
    this.sum = 0;
    this.frame = [];
    this.port.onmessage = () => {
      this.done = true;
      this.flush();
      this.port.postMessage(null);
    };
  }
  flush() {
    if (!this.frame.length) return;
    const samples = Float32Array.from(this.frame);
    this.port.postMessage(samples, [samples.buffer]);
    this.frame = [];
  }
  process(inputs) {
    if (this.done) return false;
    const input = inputs[0][0];
    if (!input) return true;
    for (const value of input) {
      let left = 1;
      while (left > 0) {
        const weight = Math.min(this.room, left);
        this.sum += value * weight;
        this.room -= weight;
        left -= weight;
        if (this.room < 1e-8) {
          this.frame.push(this.sum / this.ratio);
          this.room = this.ratio;
          this.sum = 0;
        }
      }
    }
    if (this.frame.length >= 800) this.flush();
    return true;
  }
}
registerProcessor("microphone", Microphone);
