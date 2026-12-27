import { motion } from "motion/react";

const WIDTH = 528;
const HEIGHT = 42;
const STEP = HEIGHT + 4;
const RIM = 14;
const BEND = 7;
const BOX = { x: 0, y: 0, width: WIDTH, height: HEIGHT };

function lens() {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(WIDTH, HEIGHT);
  const radius = HEIGHT / 2;
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const dx = x + 0.5 - Math.min(Math.max(x + 0.5, radius), WIDTH - radius);
      const dy = y + 0.5 - radius;
      const far = Math.hypot(dx, dy);
      const rim = Math.min(1, Math.max(0, 1 - (radius - far) / RIM)) ** 2;
      image.data.set([127.5 - (dx / far) * rim * 127.5, 127.5 - (dy / far) * rim * 127.5, 0, 255], (y * WIDTH + x) * 4);
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas.toDataURL();
}

const MAP = lens();

const CHANNELS = [
  { name: "red", scale: BEND, matrix: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" },
  { name: "green", scale: BEND * 0.9, matrix: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" },
  { name: "blue", scale: BEND * 0.8, matrix: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" },
];

export function GlassCursor({ index }: { index: number }) {
  const move = {
    initial: false as const,
    animate: { y: index * STEP },
    transition: { type: "spring" as const, duration: 0.35, bounce: 0 },
    style: { width: WIDTH, height: HEIGHT },
  };

  return (
    <>
      <svg width="0" height="0" aria-hidden="true" className="absolute">
        <filter id="search-lens" {...BOX} filterUnits="userSpaceOnUse" colorInterpolationFilters="sRGB">
          <feImage href={MAP} {...BOX} preserveAspectRatio="none" result="map" />
          {CHANNELS.map(({ name, scale, matrix }) => [
            <feDisplacementMap key={name} in="SourceGraphic" in2="map" scale={scale * 2} xChannelSelector="R" yChannelSelector="G" />,
            <feColorMatrix key={`${name}-only`} values={matrix} result={name} />,
          ])}
          <feBlend in="red" in2="green" mode="screen" />
          <feBlend in2="blue" mode="screen" />
        </filter>
      </svg>
      <motion.div {...move} aria-hidden="true" className="glass-cursor absolute left-5 top-2 rounded-full" />
      <motion.div {...move} aria-hidden="true" className="glass-cursor-rim pointer-events-none absolute left-5 top-2 z-20 rounded-full" />
    </>
  );
}
