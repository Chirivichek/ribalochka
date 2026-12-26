import {
  Application,
  RendererType,
  ResizePlugin,
  TickerPlugin,
  WebGLRenderer,
} from 'pixi.js';

import type { IScene } from '@/common/types';

import { isIOS } from '@/common/utils/device.util';

import BackgroundTimerWorker from './workers/backgroundTimer.worker?worker';

/** The longest simulation step; Pixi's ticker caps its frames the same. */
const MAX_BACKGROUND_STEP_SEC = 0.1;
/**
 * The longest background gap that is still simulated. Browsers wake a
 * hidden page's timers once a second, or once a minute after a while:
 * all of that is game time (bites happen, the notification tells of them).
 */
const MAX_BACKGROUND_CATCHUP_SEC = 65;

export class Game {
  private app!: Application;
  private currentScene: IScene | null = null;
  private isDestroyed = false;
  /** True only once the renderer has initialized and the canvas is mounted. */
  private isInitialized = false;
  /** Guards against destroying the Pixi application twice. */
  private isAppDestroyed = false;
  private tickerHandler: ((ticker: { deltaMS: number }) => void) | null = null;
  private worker: Worker | null = null;
  private handleVisibilityChange: (() => void) | null = null;

  async init(container: HTMLDivElement): Promise<void> {
    this.app = new Application();

    const W = container.clientWidth || window.innerWidth;
    const H = container.clientHeight || window.innerHeight;

    // Phones report a DPR of 3-4: at full density, with antialiasing, the
    // scene draws 9-16x the pixels for little visible gain. iOS keeps 3.
    const maxResolution = isIOS
      ? Math.min(window.devicePixelRatio || 2, 3)
      : Math.min(window.devicePixelRatio || 1, 2);

    try {
      // The WebGL renderer is created directly instead of going through
      // `app.init()`/`autoDetectRenderer`: when Pixi's WebGL probe fails
      // it falls through to WebGPU, which logs "No available adapters"
      // (and a WebGPU renderer breaks on this engine's GlProgram-based
      // effects, crashing the batcher with "reading 'push'"). Constructing
      // WebGLRenderer ourselves skips the probe entirely — either we get
      // a real WebGL renderer or init throws cleanly below.
      const renderer = new WebGLRenderer();
      await renderer.init({
        width: W,
        height: H,
        backgroundColor: 0x0d1b2a,
        antialias: true,
        resolution: maxResolution,
        autoDensity: true,
        roundPixels: false,
        powerPreference: 'high-performance',
      });

      if (renderer.type !== RendererType.WEBGL) {
        throw new Error(
          `Expected a WebGL renderer, got ${String(renderer.type)}`,
        );
      }

      this.app.renderer = renderer;
      // The plugins Application.init() would run, in the same order.
      // TickerPlugin with `autoStart: false`: the ticker must not run
      // before init resolves — a StrictMode unmount in between would
      // render on a half-built app. It is started explicitly below,
      // once the renderer and its systems are fully initialized.
      ResizePlugin.init.call(this.app, {});
      TickerPlugin.init.call(this.app, { autoStart: false });

      if (!this.app.ticker) {
        throw new Error('PixiJS ticker was not initialized');
      }
    } catch (error) {
      // A failed init (e.g. no WebGL context) leaves a half-built app:
      // tear it down instead of leaving its ticker/canvas behind.
      this.destroyApp();
      throw error;
    }

    // Unmounted while init was in flight (StrictMode, screen change):
    // the app is fully built now, so destroying it here is safe.
    if (this.isDestroyed) {
      this.destroyApp();
      return;
    }

    this.isInitialized = true;

    this.app.canvas.style.display = 'block';
    this.app.canvas.style.width = '100%';
    this.app.canvas.style.height = '100%';
    this.app.canvas.style.border = 'none';
    this.app.canvas.style.outline = 'none';
    this.app.canvas.style.margin = '0';
    container.appendChild(this.app.canvas);

    this.tickerHandler = (ticker) => {
      if (this.isDestroyed || document.hidden) return;
      this.currentScene?.update(ticker.deltaMS / 1000);
    };
    this.app.ticker.add(this.tickerHandler);
    this.app.ticker.start();

    this.worker = new BackgroundTimerWorker();
    this.worker.onmessage = (e: MessageEvent<{ dt: number }>) => {
      if (!document.hidden || this.isDestroyed) return;

      // A hidden tab ticks every 100 ms, less often when the browser
      // throttles it: every gap is simulated in steps like the visible
      // ticker's, never in one huge step that would break the line or
      // teleport the fish. A longer gap is a frozen page (iOS, a sleeping
      // laptop): skipped, as the ticker does.
      let remaining =
        e.data.dt > MAX_BACKGROUND_CATCHUP_SEC
          ? MAX_BACKGROUND_STEP_SEC
          : e.data.dt;
      while (remaining > 0 && this.currentScene) {
        const step = Math.min(remaining, MAX_BACKGROUND_STEP_SEC);
        this.currentScene.update(step);
        remaining -= step;
      }
    };

    this.handleVisibilityChange = () => {
      if (document.hidden) {
        this.worker?.postMessage('start');
      } else {
        this.worker?.postMessage('stop');
      }
    };
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  async loadScene(scene: IScene): Promise<void> {
    // Never touch the stage before init finished (or after destroy):
    // the renderer/stage may not exist yet.
    if (this.isDestroyed || !this.isInitialized) return;

    if (this.currentScene) {
      this.currentScene.destroy();
      this.app.stage.removeChildren();
      this.currentScene = null;
    }
    await scene.init(this.app.stage, this.app);

    // destroy() ran while the scene was loading: do not leave it running
    // (with its keyboard listeners) on a dead game.
    if (this.isDestroyed) {
      try {
        scene.destroy();
      } catch {
        void 0;
      }
      return;
    }

    this.currentScene = scene;
  }

  resize(width: number, height: number): void {
    if (!this.app?.renderer) return;
    this.app.renderer.resize(width, height);
    this.currentScene?.resize(width, height);
  }

  get canvas(): HTMLCanvasElement | undefined {
    return this.app?.canvas;
  }
  get width(): number {
    return this.app?.renderer?.width ?? 0;
  }
  get height(): number {
    return this.app?.renderer?.height ?? 0;
  }

  /**
   * Tears the Pixi application down at most once, and only once it was
   * actually initialized — destroying mid-init crashes the renderer
   * ("Cannot read properties of undefined (reading 'push')"), and the
   * in-flight init() destroys the app itself when it resolves.
   */
  private destroyApp(): void {
    if (this.isAppDestroyed || !this.app) return;
    this.isAppDestroyed = true;

    try {
      this.app.ticker?.stop();
    } catch {
      void 0;
    }
    try {
      this.app.destroy(false);
    } catch {
      void 0;
    }
    this.isInitialized = false;
  }

  destroy(): void {
    if (this.isDestroyed) return;
    this.isDestroyed = true;

    if (this.handleVisibilityChange) {
      document.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange,
      );
      this.handleVisibilityChange = null;
    }
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    try {
      this.currentScene?.destroy();
    } catch {
      void 0;
    }
    this.currentScene = null;

    try {
      if (this.tickerHandler) {
        this.app?.ticker?.remove(this.tickerHandler);
        this.tickerHandler = null;
      }
      this.app?.ticker?.stop();
    } catch {
      void 0;
    }
    try {
      if (this.app?.canvas) {
        this.app.canvas.remove();
      }
    } catch {
      void 0;
    }

    if (this.isInitialized) {
      this.destroyApp();
    }
    // Not initialized yet: init() is still in flight (or failed). When it
    // resolves it sees isDestroyed and calls destroyApp() itself; a failed
    // init already went through destroyApp() in the catch above.
  }
}
