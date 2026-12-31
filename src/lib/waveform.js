// Draws a voice as a treeline on the horizon, mirrored in the lake below.
const step = 8.5; // Pixels from one bar to the next.
const thick = 5;

export const barCount = (width) => Math.max(1, Math.round(width / step));

// Fits levels of 0 to 1 into `count` bars, the loudest one full height.
export function barsOf(levels, count) {
  const top = Math.max(0.3, ...levels);
  return Array.from({ length: count }, (_, i) => {
    const from = Math.floor((i * levels.length) / count);
    const to = Math.max(from + 1, ((i + 1) * levels.length) / count);
    return Math.max(0, ...levels.slice(from, to)) / top;
  });
}

// The first `played` part of the width is highlighted. With `lift`, the bars
// around that point rise a little.
export function drawBars(canvas, bars, played, lift = 0) {
  const { clientWidth: width, clientHeight: height } = canvas;
  if (!width) return;
  const w = Math.round(width * devicePixelRatio);
  const h = Math.round(height * devicePixelRatio);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const c = canvas.getContext("2d");
  c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
  c.clearRect(0, 0, width, height);
  // Canvas colours don't understand light-dark(), so borrow computed ones.
  const { color, outlineColor } = getComputedStyle(canvas);
  const horizon = (height * 2) / 3;
  const bar = (x, y, tall) => {
    c.beginPath();
    c.roundRect(x, y, thick, tall, thick / 2);
    c.fill();
  };
  bars.forEach((level, i) => {
    const away = i + 0.5 - played * bars.length;
    const raised = level * (1 + lift * Math.exp(-(away * away) / 6));
    const tall = Math.max(thick, Math.min(1, raised) * (horizon - 6));
    const x = ((i + 0.5) * width) / bars.length - thick / 2;
    c.fillStyle = away < 0 ? outlineColor : color;
    c.globalAlpha = 1;
    bar(x, horizon - 1 - tall, tall);
    c.globalAlpha = 0.4;
    bar(x, horizon + 4, Math.max(thick, tall * 0.42));
  });
}

// The loudest moment of each 20 ms.
export function levelsOf(pcm, sampleRate) {
  const size = Math.round(sampleRate / 50);
  const levels = [];
  for (let at = 0; at < pcm.length; at += size) {
    let peak = 0;
    for (const v of pcm.subarray(at, at + size))
      peak = Math.max(peak, Math.abs(v));
    levels.push(peak);
  }
  return levels;
}
