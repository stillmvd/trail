const MIN_MS = 1000;
const READY_MS = 1500;
const FADE_MS = 320;
const WAVE_MS = 1200;
const WAVE_EASE = "cubic-bezier(0.3, 0.2, 0.75, 0.75)";

const COLS = 420;
const ROWS = 300;
const REACH = 0.26;
const FRONT = REACH + 0.13;
const SPAN = FRONT + 0.02 + REACH;
const START = 1 + FRONT;
const END = FRONT - SPAN;
const SCALE = 0.1;

const bell = (x: number) => Math.exp(-x * x);
const bulge = (y: number) => bell((y - 0.5) * 3.4);
const front = (y: number) => 0.017 * Math.cos(2 * Math.PI * y - 0.45) - 0.13 * bulge(y);

function plates(width: number, height: number) {
  const [map, light] = [0, 1].map(() => {
    const canvas = document.createElement("canvas");
    canvas.width = COLS;
    canvas.height = ROWS;
    const ctx = canvas.getContext("2d")!;
    return { canvas, ctx, image: ctx.createImageData(COLS, ROWS) };
  });
  const level = (px: number) => 255 * (0.5 + px / (SCALE * width));

  for (let row = 0; row < ROWS; row++) {
    const y = (row + 0.5) / ROWS;
    const loose = 1 + 0.08 * Math.sin(y * 5.4 - 2) - 0.16 * bulge(y);
    for (let col = 0; col < COLS; col++) {
      const u = (col + 0.5) / COLS;
      const x = (u * SPAN - FRONT - front(y)) / loose;
      const rim = Math.min(1, u * 12, (1 - u) * 12);
      const lens = bell(x * 14) * rim;
      const band = bell(x * 6.2) * rim;
      const dx = (1.22 * x * lens - 0.004 * Math.sin(x * 48) * band) * width;
      const dy = ((y - 0.5) * 0.023 * lens + 0.013 * Math.sin(y * 7.5 + x * 21) * band) * height;
      const split = (0.0036 * lens + 0.0012 * band) * width;
      const at = (row * COLS + col) * 4;
      map.image.data.set(
        [level(dx - split), level(Math.min((1 - y) * height, Math.max(-y * height, dy))), level(dx + split), 255],
        at,
      );

      const ridge = x + 0.023 * Math.cos(2 * Math.PI * y) + 0.008 + 0.008 * Math.sin(y * 14);
      const glint =
        rim *
        (0.19 * bell(ridge * 63) +
          0.095 * bell(ridge * 34) +
          0.08 * bell((ridge + 0.083) * 90) +
          0.18 * bell((ridge - 0.134) * 92) +
          0.075 * bell((ridge - 0.207) * 52) +
          0.061 * bell((ridge + 0.174) * 44));
      const haze = 0.13 * band * (1 - glint);
      const alpha = glint + haze;
      const tone = alpha ? (255 * (glint + 0.53 * haze)) / alpha : 0;
      light.image.data.set([tone, tone, tone, 255 * alpha], at);
    }
  }
  return [map, light].map(({ canvas, ctx, image }) => {
    ctx.putImageData(image, 0, 0);
    return canvas.toDataURL();
  });
}

function wave(splash: HTMLElement) {
  const { innerWidth: width, innerHeight: height } = window;
  const [map, light] = plates(width, height);
  const box = `x="0" y="0" width="${SPAN * width}" height="${height}"`;
  const bend = (map: string, channel: string, [r, g, b]: number[], name: string) =>
    `<feDisplacementMap in="SourceGraphic" in2="${map}" scale="${SCALE * width}" xChannelSelector="${channel}" yChannelSelector="G"/>
    <feColorMatrix values="${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0" result="${name}"/>`;

  const layer = document.createElement("div");
  layer.id = "splash-wave";
  layer.style.cssText = `width:${SPAN * width}px;background-image:url(${light})`;
  layer.innerHTML = `<svg width="0" height="0" aria-hidden="true"><filter id="splash-bend" ${box} filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">
    <feImage href="${map}" ${box} preserveAspectRatio="none" result="map"/>
    <feColorMatrix values="0.5 0 0.5 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0" result="mid"/>
    ${bend("map", "R", [1, 0, 0], "red")}
    ${bend("mid", "R", [0, 1, 0], "green")}
    ${bend("map", "B", [0, 0, 1], "blue")}
    <feBlend in2="green" mode="screen"/>
    <feBlend in2="red" mode="screen"/>
  </filter></svg>`;
  document.body.append(layer);

  const edge = Array.from({ length: 61 }, (_, i) => `${((START + front(i / 60)) * width).toFixed(1)} ${((i / 60) * height).toFixed(1)}`);
  splash.style.clipPath = `path("M${-START * width} 0L${edge.join("L")}L${-START * width} ${height}Z")`;

  const slide = (el: Element, from: number, to: number) =>
    el.animate({ transform: [from, to].map((x) => `translateX(${x * width}px)`) }, { duration: WAVE_MS, easing: WAVE_EASE, fill: "both" });
  slide(splash, 0, END - START);
  slide(splash.firstElementChild!, 0, START - END);
  slide(layer, START - FRONT, END - FRONT).onfinish = () => {
    splash.remove();
    layer.remove();
  };
}

export function leaveSplash() {
  const splash = document.getElementById("splash");
  if (!splash) return;
  const leave = () => {
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => splash.remove(), document.hidden ? 0 : still ? FADE_MS : WAVE_MS + READY_MS);
    if (still) splash.animate({ opacity: 0 }, { duration: FADE_MS, fill: "both" });
    else if (!document.hidden) wave(splash);
  };
  window.setTimeout(() => requestIdleCallback(leave, { timeout: READY_MS }), Math.max(0, MIN_MS - performance.now()));
}
