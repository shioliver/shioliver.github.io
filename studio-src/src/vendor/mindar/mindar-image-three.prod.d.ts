import type { Group, PerspectiveCamera, Scene, WebGLRenderer } from 'three';

export interface MindARAnchor {
  group: Group;
  onTargetFound: (() => void) | null;
  onTargetLost: (() => void) | null;
}
export interface MindARThreeOptions {
  container: HTMLElement;
  imageTargetSrc: string;
  maxTrack?: number;
  uiLoading?: string;
  uiScanning?: string;
  uiError?: string;
  filterMinCF?: number;
  filterBeta?: number;
  warmupTolerance?: number;
  missTolerance?: number;
}
export class MindARThree {
  constructor(options: MindARThreeOptions);
  renderer: WebGLRenderer;
  scene: Scene;
  camera: PerspectiveCamera;
  addAnchor(targetIndex: number): MindARAnchor;
  start(): Promise<void>;
  stop(): void;
}
