/* Звук с микрофона: собирает по ~20 мс и отдаёт сразу в поток распознавания, минуя страницу */
declare const AudioWorkletProcessor: { new(): { readonly port: MessagePort } };
declare const registerProcessor: (name: string, c: unknown) => void;
registerProcessor('mic', class extends AudioWorkletProcessor {
  private buf = new Float32Array(1024); private n = 0; private to: MessagePort | null = null;
  constructor() { super(); this.port.onmessage = (e: MessageEvent<MessagePort>) => { this.to = e.data; }; }
  process([input]: Float32Array[][]): boolean {
    const x = input?.[0]; if (!x) return true;
    this.buf.set(x, this.n); this.n += x.length;
    if (this.n + x.length > this.buf.length) { this.to?.postMessage(this.buf.slice(0, this.n)); this.n = 0; }
    return true;
  }
});
