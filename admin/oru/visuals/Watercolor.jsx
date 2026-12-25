import { useEffect, useRef } from 'react';

// Local canvas wash. Distort two pigment fronts and darken the drying contours.
function noiseField() {
  const grid = new Float32Array(256 * 256);
  let seed = 4709;
  for (let i = 0; i < grid.length; i++) grid[i] = (seed = (seed * 16807) % 2147483647) / 2147483647;
  return (x, y) => {
    const ix = Math.floor(x),
      iy = Math.floor(y),
      dx = x - ix,
      dy = y - iy;
    const u = dx * dx * (3 - 2 * dx),
      v = dy * dy * (3 - 2 * dy);
    const a = ix & 255,
      b = (ix + 1) & 255,
      r = (iy & 255) << 8,
      s = ((iy + 1) & 255) << 8;
    return (
      ((1 - u) * grid[r + a] + u * grid[r + b]) * (1 - v) + ((1 - u) * grid[s + a] + u * grid[s + b]) * v
    );
  };
}
const rgb = (hex) => hex.match(/[a-f\d]{2}/gi).map((v) => parseInt(v, 16));
export default function Watercolor({ color1, color2, pigmentColor, grain }) {
  const ref = useRef();
  useEffect(() => {
    const c = ref.current,
      ctx = c.getContext('2d'),
      noise = noiseField();
    const ink = rgb(color1),
      paper = rgb(color2),
      violet = rgb(pigmentColor);
    function paint() {
      const w = 680,
        h = 320;
      c.width = w;
      c.height = h;
      const img = ctx.createImageData(w, h);
      for (let j = 0; j < h; j++)
        for (let i = 0; i < w; i++) {
          const x = i / w,
            y = j / h;
          const graininess = noise(i * 3.7, j * 5.1) - 0.5;
          const warp = noise(5 * x, 3 * y) - 0.5;
          let field = 0.52 + y * 0.65 - x * 0.51 + 0.48 * warp;
          let amp = 0.32;
          for (let k = 1; k <= 32; k *= 2) {
            field += amp * (noise(3.6 * k * x + warp * k, 2 * k * y + field * k) - 0.5);
            amp *= 0.57;
          }
          const bloom = Math.exp(-Math.pow((field - 0.56) * 3.15, 2));
          const pool =
            Math.exp(-Math.abs(field - 0.47) * 53) + 0.8 * Math.exp(-Math.abs(field - 0.76) * 71);
          const mix = 0.5 + 0.5 * Math.sin(field * 5.4 + 0.62 * warp);
          const light =
            bloom * (1.05 + grain * graininess * 2 + 0.15 * noise(x * 45, y * 23)) + 0.5 * pool;
          const p = (i + j * w) * 4;
          for (let d = 0; d < 3; d++)
            img.data[p + d] =
              paper[d] + (ink[d] * mix + violet[d] * (1 - mix) - paper[d]) * light + graininess * 8;
          img.data[p + 3] = 255;
        }
      ctx.putImageData(img, 0, 0);
    }
    const id = requestAnimationFrame(paint);
    return () => cancelAnimationFrame(id);
  }, [color1, color2, pigmentColor, grain]);
  return <canvas className="pigment" ref={ref} />;
}
