import { useEffect, useRef } from 'react';

// Rotated, phase-shifted rings surround a dark core. Cache the field between resizes.
export function Orb({ active = false }) {
  const ref = useRef();
  useEffect(() => {
    const canvas = ref.current,
      c = canvas.getContext('2d');
    function paint() {
      const w = canvas.clientWidth,
        h = canvas.clientHeight,
        s = Math.min(devicePixelRatio, 2);
      canvas.width = w * s;
      canvas.height = h * s;
      c.scale(s, s);
      const r = Math.min(w * 0.31, h * 0.335);
      c.translate(w / 2, h / 2);
      const haze = c.createRadialGradient(0, 0, r * 0.4, 0, 0, r * 2.15);
      ['#406dff22', '#4c72ff45', '#3541cf16', '#20104d00'].forEach((x, i) =>
        haze.addColorStop(i / 3, x),
      );
      c.fillStyle = haze;
      c.fillRect(-w / 2, -h / 2, w, h);
      c.globalCompositeOperation = 'lighter';
      let seed = 180;
      const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 1000; i++) {
        const x = (rnd() - 0.5) * w,
          y = (rnd() - 0.5) * h;
        c.fillStyle = 'rgba(148,187,255,' + rnd() * 0.66 + ')';
        if (Math.hypot(x, y) > r * 0.94) c.fillRect(x, y, rnd() * 1.6, rnd() * 1.6);
      }
      const g = c.createLinearGradient(-r, -r, r * 0.8, r);
      ['#3686ff', '#4bf2ff', '#5279ff', '#9c67ff', '#f292ff'].forEach((x, i) =>
        g.addColorStop(i / 4, x),
      );
      c.strokeStyle = g;
      for (let j = 0; j < 48; j++) {
        c.beginPath();
        for (let x = -w / 2; x <= w / 2; x += 2) {
          let k = x / r,
            y =
              r *
              (0.35 * Math.sin(k * 2.3 + j * 0.035) +
                0.1 * Math.cos(k * 4) +
                0.003 * j +
                0.05 * j * Math.sin(k) * 0.2);
          if (Math.abs(k) < 0.96) c.moveTo(x, y);
          else c.lineTo(x, y);
        }
        c.lineWidth = 0.6;
        c.globalAlpha = 0.11;
        c.stroke();
      }
      for (let j = 0; j < 178; j++) {
        const t = (j * Math.PI) / 89;
        c.beginPath();
        for (let i = 0; i <= 360; i++) {
          let a = (i * Math.PI) / 180,
            rad =
              r *
              (0.88 +
                0.12 * Math.sin(a * 3 + t) +
                0.08 * Math.cos(5 * a - t * 2) +
                0.08 * Math.cos(t + a));
          c.lineTo(rad * Math.cos(a), rad * Math.sin(a));
        }
        c.globalAlpha = 0.18 + 0.1 * Math.sin(t);
        c.lineWidth = Math.max(0.54, r * 0.006);
        c.stroke();
      }
    }
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  return <canvas ref={ref} className={'orb ' + (active ? 'pulse' : '')} aria-hidden="true" />;
}
