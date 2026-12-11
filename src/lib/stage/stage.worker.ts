/// The stage in a worker: three, R3F and every frame's work happen here, off the page's thread.
import { handle } from "./core";
import type { FromStage, ToStage } from "./protocol";

interface WorkerScope {
  onmessage: ((event: MessageEvent<ToStage>) => void) | null;
  postMessage(message: FromStage): void;
}

const scope = globalThis as unknown as WorkerScope;

scope.onmessage = (event) => handle(event.data, (message) => scope.postMessage(message));
