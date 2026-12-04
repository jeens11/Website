import { LAYOUT } from './environment.js';

// A small park map, north up: meadow, the roads, the mountains to the west,
// each destination as a pin in its colour (the HTML buttons on top carry the
// number and name), the car as an arrow, and a dashed line while auto-driving.
export function createMiniMap(canvas, markerContainer, gates, player, worldRadius) {
  const context = canvas.getContext('2d');
  const peaks = Array.from({ length: 9 }, (_, i) => ({ t: i / 8, h: 0.6 + ((i * 37) % 10) / 22 }));

  return function drawMiniMap({ nearestIndex, near, target }) {
    const rect = canvas.getBoundingClientRect();
    const size = Math.min(rect.width, rect.height);
    if (!size) return;

    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const pixels = Math.round(size * ratio);
    if (canvas.width !== pixels || canvas.height !== pixels) {
      canvas.width = pixels;
      canvas.height = pixels;
    }
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.clearRect(0, 0, size, size);

    const center = size / 2;
    const radius = size / 2 - 6;
    const scale = radius / worldRadius;
    const at = (x, z) => [center + x * scale, center + z * scale];

    // Forest beyond the meadow, then the meadow itself.
    context.fillStyle = '#9fb08a';
    context.fillRect(0, 0, size, size);
    context.fillStyle = '#dfe3c6';
    context.beginPath();
    context.arc(center, center, radius, 0, Math.PI * 2);
    context.fill();
    // The Rockies along the west edge: one jagged ridge with snow on the tips.
    context.fillStyle = '#8a8f9c';
    context.beginPath();
    context.moveTo(0, 0);
    peaks.forEach(({ t, h }, i) => {
      const y = size * t;
      context.lineTo(size * 0.06 * h + 4, y);
      if (i < peaks.length - 1) context.lineTo(4, y + size / 16);
    });
    context.lineTo(0, size);
    context.closePath();
    context.fill();
    // Roads: roundabout, ring road and the six avenues.
    context.strokeStyle = '#6d6a64';
    context.lineCap = 'round';
    context.lineWidth = Math.max(2, size * 0.026);
    for (const r of [LAYOUT.roundabout, LAYOUT.ring]) {
      context.beginPath();
      context.arc(center, center, r * scale, 0, Math.PI * 2);
      context.stroke();
    }
    gates.forEach((gate) => {
      context.beginPath();
      context.moveTo(...at(Math.cos(gate.angle) * LAYOUT.roundabout, Math.sin(gate.angle) * LAYOUT.roundabout));
      context.lineTo(...at(gate.pos.x, gate.pos.z));
      context.stroke();
    });

    // Auto-drive route: a dashed line to where the car is heading.
    const [carX, carY] = at(player.car.position.x, player.car.position.z);
    if (target) {
      context.save();
      context.setLineDash([4, 4]);
      context.strokeStyle = '#b8362b';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(carX, carY);
      context.lineTo(...at(target.x, target.z));
      context.stroke();
      context.restore();
    }

    gates.forEach((gate, index) => {
      const [x, y] = at(gate.pos.x, gate.pos.z);
      context.fillStyle = gate.color ? `#${gate.color.getHexString()}` : '#477cff';
      context.beginPath();
      context.arc(x, y, Math.max(4, size * 0.05), 0, Math.PI * 2);
      context.fill();

      const marker = markerContainer.children[index];
      if (marker) {
        marker.style.left = `${x}px`;
        marker.style.top = `${y}px`;
        // Names sit below each pin, except the bottom one, which sits above.
        marker.dataset.side = Math.sin(gate.angle) > 0.9 ? 'above' : 'below';
        if (gate.color) marker.style.setProperty('--accent', `#${gate.color.getHexString()}`);
        const here = index === nearestIndex && near;
        marker.classList.toggle('active', here);
        if (here) marker.setAttribute('aria-current', 'location');
        else marker.removeAttribute('aria-current');
      }
    });

    // The car: a red arrow with a pale outline, kept inside the map.
    const dx = carX - center;
    const dy = carY - center;
    const distance = Math.hypot(dx, dy);
    const limit = radius - 7;
    const px = distance > limit ? center + (dx / distance) * limit : carX;
    const py = distance > limit ? center + (dy / distance) * limit : carY;
    context.save();
    context.translate(px, py);
    context.rotate(-player.car.rotation.y);
    const s = Math.max(1, size / 180);
    context.fillStyle = '#b8362b';
    context.strokeStyle = '#fbf6ea';
    context.lineWidth = 2;
    context.beginPath();
    context.moveTo(0, -8 * s);
    context.lineTo(5.6 * s, 6 * s);
    context.lineTo(0, 3 * s);
    context.lineTo(-5.6 * s, 6 * s);
    context.closePath();
    context.stroke();
    context.fill();
    context.restore();

    // North.
    context.fillStyle = '#2f3d33';
    context.font = `600 ${Math.max(9, size * 0.05)}px "IBM Plex Sans", Arial, sans-serif`;
    context.textAlign = 'center';
    context.fillText('N', size - 14, 18);
    context.textAlign = 'left';
  };
}
