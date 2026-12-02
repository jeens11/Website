// Golden hour over the foothills: a fixed sky gradient from soft blue overhead
// to warm peach at the horizon, matched by a warm haze (fog) so distant hills
// and the Rockies fade naturally. The light does not cycle; it stays readable.
const STOPS = [
  [0, '#7b98be'],
  [0.32, '#a9bfd6'],
  [0.47, '#e9d6bd'],
  [0.5, '#f2cfa6'],
  [0.56, '#e6c9a4'],
  [1, '#c9b48f'],
];
export const HAZE = 0xe8d2b3;

export function createSky(THREE, scene) {
  const canvas = document.createElement('canvas');
  canvas.width = 8;
  canvas.height = 512;
  const context = canvas.getContext('2d');
  const gradient = context.createLinearGradient(0, 0, 0, 512);
  STOPS.forEach(([offset, color]) => gradient.addColorStop(offset, color));
  context.fillStyle = gradient;
  context.fillRect(0, 0, 8, 512);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  scene.background = texture;
  return { update: () => 0 };
}
