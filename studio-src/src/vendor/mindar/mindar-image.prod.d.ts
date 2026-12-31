export class Compiler {
  compileImageTargets(images: HTMLImageElement[], onProgress: (p: number) => void): Promise<unknown>;
  exportData(): ArrayBuffer | Uint8Array | Promise<ArrayBuffer | Uint8Array>;
}
export class Controller {}
export const UI: unknown;
