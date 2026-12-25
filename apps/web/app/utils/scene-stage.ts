import { PCFShadowMap, WebGLRenderer } from "three";

/** What a 3D view draws on: a canvas that fills its parent and is only drawn when asked to. */
export interface SceneStage {
  renderer: WebGLRenderer;
  requestDraw: () => void;
  /** Resolves a CSS custom property to its value. */
  cssColor: (property: string) => string;
  dispose: () => void;
}

/**
 * Prepares `canvas` for three.js. `resized` runs at once and whenever the size changes, `draw` in
 * the next animation frame after something asked for it. Throws when the browser has no WebGL.
 */
export function createSceneStage(
  canvas: HTMLCanvasElement,
  on: { resized: (size: { width: number; height: number }) => void; draw: (now: number) => void },
): SceneStage {
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  const css = getComputedStyle(canvas);
  const cssColor = (property: string) => css.getPropertyValue(property).trim();
  renderer.setClearColor(cssColor("--ground"));
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;

  let frame = 0;
  const requestDraw = () => {
    frame ||= requestAnimationFrame((now) => {
      frame = 0;
      on.draw(now);
    });
  };
  const resize = () => {
    const { width, height } = canvas.parentElement!.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setSize(width, height, false);
    on.resized({ width, height });
    requestDraw();
  };
  resize();
  const observer = new ResizeObserver(resize);
  observer.observe(canvas.parentElement!);

  return {
    renderer,
    requestDraw,
    cssColor,
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.dispose();
    },
  };
}
