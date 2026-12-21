export interface RenderStats {
  readonly entities: number;
  readonly cachedChunks: number;
  readonly drawMs: number;
}

export interface Renderer<TState> {
  attach(canvas: HTMLCanvasElement): void;
  resize(cssWidth: number, cssHeight: number, dpr: number): void;
  render(state: TState, nowMs: number): RenderStats;
  dispose(): void;
}
