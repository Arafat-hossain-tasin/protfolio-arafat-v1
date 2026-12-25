import * as globeModule from '@oru/globe';
import * as washModule from '@oru/watercolor';

function component(module, name) {
  return module[name] ?? module.default;
}
const Globe = component(globeModule, 'Globe');
const Watercolor = component(washModule, 'Watercolor');
const markers = [
  { label: 'Dhaka', lat: 23.81, lng: 90.41, color: '#75fff1', size: 1.25 },
  { label: 'London', lat: 51.51, lng: -0.13, color: '#c0b2ff' },
  { label: 'Tokyo', lat: 35.68, lng: 139.69, color: '#94dfff' },
  { lat: 1.35, lng: 103.82, color: '#abafff' },
  { lat: 25.2, lng: 55.27, color: '#b8acff' },
  { lat: -33.87, lng: 151.21, color: '#8be0ff' },
  { lat: 40.71, lng: -74, color: '#91b8ff' },
  { lat: 37.77, lng: -122.42, color: '#98ffe7' },
];
const arcs = markers.slice(1).map(({ lat, lng, color }, index) => ({
  from: index === 5 ? [51.51, -0.13] : index === 6 ? [40.71, -74] : [markers[0].lat, markers[0].lng],
  to: [lat, lng],
  color,
}));

export function WorkspaceGlobe() {
  return (
    <div
      className="world"
      role="img"
      aria-label="Dotted globe with arcs from Dhaka to cities around the world"
    >
      <Globe
        theme="dark"
        markers={markers}
        arcs={arcs}
        baseColor="#0d1a3c"
        dotColor="#93c8ff"
        accentColor="#75fff1"
        glowColor="#638afa"
        longitude={77}
        tilt={20}
        dotCount={24500}
        dotSize={0.56}
        arcHeight={0.26}
        draggable
        rotationSpeed={0}
      />
    </div>
  );
}
export function Ink() {
  return (
    <div className="wash" aria-hidden="true">
      <Watercolor
        theme="dark"
        color1="#334fb3"
        pigmentColor="#7754c0"
        color2="#101631"
        angle={-24}
        speed={0.18}
        grain={0.082}
        scale={0.82}
        cursorInteraction={false}
        dpr={1.25}
      />
    </div>
  );
}
