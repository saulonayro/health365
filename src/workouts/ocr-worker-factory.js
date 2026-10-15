// Injetado apenas no bundle OCR, sem substituir window.Worker.
const workers=new Set();
export class Worker extends globalThis.Worker {
  constructor(...args){super(...args);workers.add(this);}
  terminate(){workers.delete(this);return super.terminate();}
}
export function terminateAll(){for(const worker of workers)worker.terminate();}
