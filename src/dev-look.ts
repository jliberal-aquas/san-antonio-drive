import type { View } from './render/view';
import type { Simulation } from './sim/simulation';

/** Development aid: put the car or a free camera anywhere and draw one frame. */
export function installLook(simulation: Simulation, view: View) {
  const look = (order: string) => {
    if (order === 'info') {
      const start = performance.now();
      const gl = view.renderer.getContext();
      for (let i = 0; i < 20; i++) view.draw(0.016);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      const { calls, triangles } = view.renderer.info.render;
      return `frame ${((performance.now() - start) / 20).toFixed(1)} ms, calls ${calls}, triangles ${triangles}`;
    }
    view.free = null;
    if (order.startsWith('cam:')) {
      view.free = order.slice(4).split(',').map(Number);
      return '';
    }
    if (order.startsWith('at:')) {
      simulation.start(order.slice(3));
      return '';
    }
    const [x, z, degrees, mode] = order.split(',');
    simulation.car.place(Number(x), Number(z), (Number(degrees) * Math.PI) / 180);
    while (view.player.mode !== (mode ?? 'chase')) view.player.nextCamera();
    return '';
  };
  Object.assign(window, { look, view });
}
