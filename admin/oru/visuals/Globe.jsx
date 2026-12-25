import { useEffect, useRef, useState } from 'react';
import { feature } from 'topojson-client';
import atlas from 'world-atlas/land-110m.json';

const rad = Math.PI / 180;
const center = 250,
  radius = 213;
let points;
// Rasterize Natural Earth coastlines once, then sample equal-spaced dots on each latitude.
function landDots() {
  if (points) return points;
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 720;
  const mask = canvas.getContext('2d');
  const land = feature(atlas, atlas.objects.land);
  for (const polygon of land.features[0].geometry.coordinates) {
    mask.beginPath();
    for (const ring of polygon) {
      // Unwrap polygons that cross the date line, then repeat the clipped part.
      let previous = ring[0][0];
      let wrap = 0;
      const path = ring.map(([lng, lat]) => {
        if (lng - previous > 180) lng -= 360;
        if (lng - previous < -180) lng += 360;
        if (Math.abs(lng) > 180) wrap = lng > 0 ? -360 : 360;
        previous = lng;
        return [lng, lat];
      });
      for (const offset of wrap ? [0, wrap] : [0]) {
        path.forEach(([lng, lat], i) =>
          mask[i ? 'lineTo' : 'moveTo']((lng + offset + 180) * 4, (90 - lat) * 4),
        );
        mask.closePath();
      }
    }
    mask.fill('evenodd');
  }
  const pixels = mask.getImageData(0, 0, 1440, 720).data;
  points = [];
  for (let lat = -84; lat < 84; lat += 1.32) {
    const n = Math.round(273 * Math.cos(lat * rad));
    for (let i = 0; i < n; i++) {
      const lng = ((i + 0.5) / n) * 360 - 180;
      const index = Math.floor((lng + 180) * 4) + Math.floor((90 - lat) * 4) * 1440;
      if (pixels[index * 4 + 3] > 100) points.push([lat, lng]);
    }
  }
  return points;
}

function projection(longitude, tilt) {
  const sin = Math.sin(tilt * rad),
    cos = Math.cos(tilt * rad);
  return (lat, lng) => {
    const a = (lng - longitude) * rad,
      b = lat * rad;
    const z = Math.cos(b) * Math.cos(a);
    return {
      x: center + radius * Math.cos(b) * Math.sin(a),
      y: center - radius * (Math.sin(b) * cos - z * sin),
      depth: Math.sin(b) * sin + z * cos,
    };
  };
}
export default function Globe({ longitude, tilt, markers, arcs, baseColor, dotColor, glowColor }) {
  const ref = useRef(),
    drag = useRef();
  const [angle, rotate] = useState(longitude);
  const project = projection(angle, tilt);
  useEffect(() => {
    const ctx = ref.current.getContext('2d');
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 500, 500);
    const shade = ctx.createRadialGradient(318, 345, 38, 250, 250, radius);
    shade.addColorStop(0, '#050b21');
    shade.addColorStop(0.68, baseColor);
    shade.addColorStop(0.95, '#263e78');
    shade.addColorStop(0.99, '#446bcc');
    shade.addColorStop(1, '#8ecbff');
    ctx.beginPath();
    ctx.arc(center, center, radius, 0, 2 * Math.PI);
    ctx.shadowColor = glowColor;
    ctx.shadowBlur = 42;
    ctx.fillStyle = shade;
    ctx.fill();
    ctx.shadowBlur = 0;
    const dots = ctx.createLinearGradient(80, 65, 380, 465);
    dots.addColorStop(0, '#effaff');
    dots.addColorStop(0.48, dotColor);
    dots.addColorStop(1, '#695ab1');
    ctx.fillStyle = dots;
    const projectDot = projection(angle, tilt);
    for (const [lat, lng] of landDots()) {
      const { x, y, depth } = projectDot(lat, lng);
      if (depth <= 0) continue;
      ctx.beginPath();
      ctx.arc(x, y, 0.53 + depth * 0.97, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [angle, tilt, baseColor, dotColor, glowColor]);
  function start(e) {
    if (!e.isPrimary || e.button !== 0) return;
    drag.current = { x: e.clientX, angle };
    e.currentTarget.setPointerCapture(e.pointerId);
  }
  function move(e) {
    if (drag.current && e.isPrimary)
      rotate(drag.current.angle - ((e.clientX - drag.current.x) / e.currentTarget.clientWidth) * 160);
  }
  return (
    <div
      className="atlas"
      onPointerDown={start}
      onPointerMove={move}
      onLostPointerCapture={() => (drag.current = null)}
      onDoubleClick={() => rotate(longitude)}
    >
      <canvas width="1000" height="1000" ref={ref} />
      <svg viewBox="0 0 500 500" fill="none" aria-hidden="true">
        {arcs.map(({ from, to, color }, i) => {
          const a = project(...from),
            b = project(...to);
          if (Math.min(a.depth, b.depth) < 0.02) return null;
          const dx = b.x - a.x,
            dy = b.y - a.y,
            side = dx > 0 ? 1 : -1;
          const d = [
            'M',
            a.x,
            a.y,
            'Q',
            a.x + dx * 0.5 + side * dy * 0.55,
            a.y + dy * 0.5 - side * dx * 0.55,
            b.x,
            b.y,
          ].join(' ');
          return (
            <g key={i}>
              <path d={d} stroke={color} opacity=".91" strokeWidth="1.95" />
              <path
                className="flowing"
                d={d}
                stroke="white"
                strokeWidth="2.4"
                strokeLinecap="round"
                pathLength="100"
                strokeDasharray="10 90"
                style={{ animationDelay: -i * 0.61 + 's' }}
              />
            </g>
          );
        })}
        {markers.map(({ lat, lng, color, size = 1 }, i) => {
          const p = project(lat, lng);
          if (p.depth <= 0.02) return null;
          return (
            <g key={i} transform={'translate(' + p.x + ' ' + p.y + ')'} fill={color}>
              <circle className="signal" r={12 * size} opacity=".28" />
              <circle r={5 * size} stroke="white" strokeWidth="1.5" />
            </g>
          );
        })}
      </svg>
      {markers
        .filter((m) => m.label)
        .map((m) => {
          const p = project(m.lat, m.lng);
          if (p.depth <= 0.02) return null;
          return (
            <span
              key={m.label}
              className={'place ' + m.label}
              style={{ left: p.x / 5 + '%', top: p.y / 5 + '%', '--pin': m.color }}
            >
              {m.label}
            </span>
          );
        })}
    </div>
  );
}
