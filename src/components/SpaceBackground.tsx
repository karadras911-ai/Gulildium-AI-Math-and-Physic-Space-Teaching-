'use client';

import { useEffect, useRef } from 'react';
import { guildiumTheme } from '@/config/visualStyle';
import { SpaceBackgroundRenderer } from '@/engine/SpaceBackgroundRenderer';

/** Stage layer 1: the living space backdrop. Fills its positioned parent and ignores input. */
export function SpaceBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }
    const renderer = new SpaceBackgroundRenderer(canvas, guildiumTheme);

    // Fires once on observe, which performs the first sizing and paint.
    const resizeObserver = new ResizeObserver(() => {
      renderer.resize(canvas.clientWidth, canvas.clientHeight, window.devicePixelRatio);
    });
    resizeObserver.observe(canvas);

    // The canvas ignores pointer events, so the cursor is tracked on the window.
    const onPointerMove = (event: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      renderer.setPointer(event.clientX - rect.left, event.clientY - rect.top);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    renderer.start();
    return () => {
      renderer.stop();
      resizeObserver.disconnect();
      window.removeEventListener('pointermove', onPointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
