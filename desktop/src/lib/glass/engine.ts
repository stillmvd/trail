import { FRAGMENT, VERTEX } from "./shader";
import { GLASS_KINDS, type GlassHover, type GlassKind } from "./settings";

export const SHAPES = {
  card: { rim: 8, outerR: 30, innerR: 22, bend: 15, plate: true },
  tile: { rim: 7, outerR: 26, innerR: 19, bend: 13, plate: true },
  pin: { rim: 5, outerR: 20, innerR: 15, bend: 9, plate: true },
  day: { rim: 4, outerR: 16, innerR: 12, bend: 7, plate: true },
  photo: { rim: 13, outerR: 28, innerR: 17, bend: 17, plate: false },
  thumb: { rim: 4, outerR: 16, innerR: 12, bend: 7, plate: false },
};
export type GlassShape = keyof typeof SHAPES;

const NEAR = "400px";
const MAX_SIDE = 1280;
const IDLE_SOURCES = 16;

type Rect = [x: number, y: number, w: number, h: number];
type Source = {
  w: number;
  h: number;
  sun: [number, number];
  glow: [number, number, number];
  photo: WebGLTexture;
  soft: WebGLTexture;
  url: string;
};
type Context = {
  gl: WebGL2RenderingContext;
  canvas: HTMLCanvasElement;
  ready: boolean;
  set: (name: string, ...v: number[]) => void;
};

function createContext(): Context | null {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl2", { alpha: true, antialias: false });
  if (!gl) return null;

  let current: WebGLProgram | null = null;

  const setup = () => {
    const program = gl.createProgram();
    current = program;
    for (const [type, code] of [
      [gl.VERTEX_SHADER, VERTEX],
      [gl.FRAGMENT_SHADER, FRAGMENT],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    finish(program);
  };

  const finish = (program: WebGLProgram) => {
    if (program !== current || gl.isContextLost()) return;
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    if (parallel && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
      setTimeout(finish, 30, program);
      return;
    }
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error("Стекло: шейдер не собрался", gl.getProgramInfoLog(program));
      return;
    }
    const locations = new Map<string, WebGLUniformLocation | null>();
    gl.useProgram(program);
    gl.bindVertexArray(gl.createVertexArray());
    const at = (name: string) => {
      if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
      return locations.get(name)!;
    };
    ctx.set = (name, ...v) => {
      if (v.length === 1) gl.uniform1f(at(name), v[0]);
      else if (v.length === 2) gl.uniform2f(at(name), v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(at(name), v[0], v[1], v[2]);
      else gl.uniform4f(at(name), v[0], v[1], v[2], v[3]);
    };
    gl.uniform1i(at("uPhoto"), 0);
    gl.uniform1i(at("uSoft"), 1);
    ctx.ready = true;
    panes.forEach((p) => void refresh(p));
  };
  const ctx: Context = { gl, canvas, ready: false, set: () => {} };

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    ctx.ready = false;
    sources.clear();
    panes.forEach((p) => {
      p.key = null;
      p.source = null;
    });
  });
  canvas.addEventListener("webglcontextrestored", setup);
  setup();
  return ctx;
}

let shared: Context | null | undefined;
export const context = () => (shared === undefined ? (shared = createContext()) : shared);

function texture(gl: WebGL2RenderingContext, image: TexImageSource, mip: boolean) {
  const t = gl.createTexture();
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.MIRRORED_REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  if (mip) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}

function tinted(color: string) {
  const c = document.createElement("canvas");
  c.width = 480;
  c.height = 360;
  const x = c.getContext("2d")!;
  const fill = (style: string | CanvasGradient) => {
    x.fillStyle = style;
    x.fillRect(0, 0, 480, 360);
  };
  const spot = (cx: number, cy: number, r: number, tone: string) => {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, tone);
    g.addColorStop(1, "transparent");
    fill(g);
  };
  fill(color);
  spot(110, 40, 320, "rgb(255 255 255 / 45%)");
  spot(420, 330, 300, "rgb(0 0 0 / 45%)");
  return c;
}

const waiting: (() => void)[] = [];

function serve() {
  waiting.pop()?.();
  if (waiting.length) requestAnimationFrame(serve);
}

const nextTurn = () =>
  new Promise<void>((go) => {
    if (waiting.push(go) === 1) requestAnimationFrame(serve);
  });

async function load(gl: WebGL2RenderingContext, from: HTMLImageElement | string): Promise<Source> {
  let image: HTMLCanvasElement | ImageBitmap;
  if (typeof from === "string") image = tinted(from);
  else {
    const { naturalWidth, naturalHeight, currentSrc } = from;
    const k = Math.min(1, MAX_SIDE / Math.max(naturalWidth, naturalHeight));
    const file = await fetch(currentSrc);
    if (!file.ok) throw new Error(`${file.status}`);
    image = await createImageBitmap(await file.blob(), {
      resizeWidth: Math.max(1, Math.round(naturalWidth * k)),
      resizeHeight: Math.max(1, Math.round(naturalHeight * k)),
      resizeQuality: "high",
    });
  }
  await nextTurn();
  const { width: w, height: h } = image;
  const small = document.createElement("canvas");
  small.width = 120;
  small.height = Math.max(1, Math.round((120 * h) / w));
  const x = small.getContext("2d", { willReadFrequently: true })!;
  x.filter = "blur(7px)";
  x.drawImage(image, -10, -10, small.width + 20, small.height + 20);

  const px = x.getImageData(0, 0, small.width, small.height).data;
  let sx = 0, sy = 0, sum = 1e-6, r = 0, g = 0, b = 0;
  for (let i = 0; i < px.length; i += 16) {
    const n = i / 4;
    const k = ((px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11) / 255) ** 5;
    sx += (n % small.width) * k;
    sy += Math.floor(n / small.width) * k;
    r += px[i] * k;
    g += px[i + 1] * k;
    b += px[i + 2] * k;
    sum += k;
  }
  const vx = sx / sum / small.width - 0.5;
  const vy = Math.min(-0.12, sy / sum / small.height - 0.62);
  const len = Math.hypot(vx, vy);
  const top = Math.max(r, g, b, 1e-6);
  const source: Source = {
    w,
    h,
    sun: [vx / len, vy / len],
    glow: [r / top, g / top, b / top],
    photo: texture(gl, image, true),
    soft: texture(gl, small, false),
    url: small.toDataURL("image/jpeg", 0.8),
  };
  if (image instanceof ImageBitmap) image.close();
  return source;
}

const sources = new Map<string, { ready: Promise<Source>; users: number }>();

function acquire(gl: WebGL2RenderingContext, key: string, from: HTMLImageElement | string) {
  let entry = sources.get(key);
  if (!entry) {
    entry = { ready: load(gl, from), users: 0 };
    const created = entry;
    created.ready.catch(() => sources.get(key) === created && sources.delete(key));
    sources.set(key, entry);
  }
  entry.users += 1;
  return entry.ready;
}

function release(gl: WebGL2RenderingContext, key: string) {
  const entry = sources.get(key);
  if (!entry) return;
  entry.users = Math.max(0, entry.users - 1);
  if (entry.users) return;
  sources.delete(key);
  sources.set(key, entry);
  const idle = [...sources].filter(([, s]) => !s.users);
  for (const [old, s] of idle.slice(0, Math.max(0, idle.length - IDLE_SOURCES))) {
    sources.delete(old);
    void s.ready.then((t) => {
      gl.deleteTexture(t.photo);
      gl.deleteTexture(t.soft);
    }, () => {});
  }
}

export type GlassOptions = {
  host: HTMLElement;
  body: HTMLElement;
  slot: HTMLElement;
  canvas: HTMLCanvasElement;
  shape: GlassShape;
  kind: GlassKind;
  hover: GlassHover;
  color: string;
};

type Pane = GlassOptions & {
  key: string | null;
  source: Source | null;
  image: HTMLImageElement | null;
  w: number;
  h: number;
  px: number;
  near: boolean;
  on: boolean;
  lift: number;
  time: number;
  at: [number, number];
  to: [number, number];
  speed: [number, number];
  tilt: [number, number];
};

const panes = new Set<Pane>();
const live = new Set<Pane>();
const reduced = matchMedia("(prefers-reduced-motion: reduce)");
let raf = 0;
let last = 0;

function draw(p: Pane) {
  const c = context();
  const source = p.source;
  if (!c?.ready || !source || !p.w) return;
  const { gl, canvas, set } = c;
  const { width: w, height: h } = p.canvas;
  if (canvas.width < w || canvas.height < h) {
    canvas.width = Math.max(canvas.width, w);
    canvas.height = Math.max(canvas.height, h);
  }
  gl.viewport(0, 0, w, h);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, source.photo);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, source.soft);

  const { rim, outerR, innerR, bend, plate } = SHAPES[p.shape];
  const inner: Rect = [rim, rim, p.w - rim * 2, plate ? p.slot.offsetHeight : p.h - rim * 2];
  const below = inner[1] + inner[3];
  const frame = inner[2] / inner[3];
  const own = source.w / source.h;
  const fx = Math.min(1, frame / own);
  const fy = Math.min(1, own / frame);
  const pull = p.lift * 0.55;
  const sun = source.sun.map((v, i) => v * (1 - pull) + p.tilt[i] * pull);
  const len = Math.hypot(sun[0], sun[1]) || 1;
  const deep = p.hover === "depth";

  set("uSize", p.w, p.h);
  set("uPx", p.px);
  set("uLod", Math.log2((source.w * fx) / (inner[2] * p.px)));
  set("uOuter", 1, 1, p.w - 2, p.h - 2);
  set("uInner", ...inner);
  set("uText", 0, below, p.w, Math.max(1, p.h - below));
  set("uFit", fx, fy, (1 - fx) * 0.5, (1 - fy) * 0.3);
  set("uOuterR", outerR);
  set("uInnerR", innerR);
  set("uRim", rim);
  set("uBend", bend);
  set("uPlate", plate ? 1 : 0);
  set("uKind", GLASS_KINDS.findIndex((k) => k.value === p.kind));
  set("uLight", document.documentElement.dataset.theme === "light" ? 1 : 0);
  set("uDrop", deep ? 0 : 1);
  set("uHover", p.lift);
  set("uTime", p.time);
  set("uMouse", ...p.at);
  set("uVel", ...p.speed);
  set("uTilt", deep ? p.tilt[0] : 0, deep ? p.tilt[1] : 0);
  set("uSun", sun[0] / len, sun[1] / len);
  set("uGlow", ...source.glow);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  const out = p.canvas.getContext("2d")!;
  out.clearRect(0, 0, w, h);
  out.drawImage(canvas, 0, canvas.height - h, w, h, 0, 0, w, h);
  p.host.dataset.glass = "on";
}

async function refresh(p: Pane) {
  const c = context();
  if (!c?.ready || !p.near || !p.w) return;
  const { image } = p;
  if (image && !(image.complete && image.naturalWidth)) return;
  const key = image ? image.currentSrc : p.color;
  if (p.key === key && p.source) return draw(p);
  const old = p.key;
  p.key = key;
  const ready = acquire(c.gl, key, image ?? p.color);
  if (old !== null) release(c.gl, old);
  try {
    const source = await ready;
    if (!panes.has(p) || p.key !== key) return;
    p.source = source;
    p.host.style.setProperty("--glass-glow", `url(${source.url})`);
    draw(p);
  } catch (e) {
    if (p.key !== key) return;
    console.warn("Стекло: снимок не загрузился", e);
    p.key = null;
    p.source = null;
    delete p.host.dataset.glass;
  }
}

function park(p: Pane) {
  if (p.key !== null) release(context()!.gl, p.key);
  p.key = null;
  p.source = null;
}

const sight = new IntersectionObserver(
  (entries) => {
    for (const { target, isIntersecting } of entries) {
      const p = [...panes].find((pane) => pane.canvas === target);
      if (!p) continue;
      p.near = isIntersecting;
      if (isIntersecting) void refresh(p);
      else park(p);
    }
  },
  { rootMargin: NEAR, scrollMargin: NEAR },
);

function settle(p: Pane, dt: number) {
  const ease = 1 - Math.exp(-dt * 8);
  const chase = 1 - Math.exp(-dt * 11);
  const aim = [p.on ? (p.to[0] / p.w) * 2 - 1 : 0, p.on ? (p.to[1] / p.h) * 2 - 1 : 0];
  p.lift += ((p.on ? 1 : 0) - p.lift) * ease;
  for (const i of [0, 1]) {
    const step = (p.to[i] - p.at[i]) * chase;
    p.at[i] += step;
    p.speed[i] += (step / Math.max(dt, 0.001) / 1500 - p.speed[i]) * 0.25;
    p.tilt[i] += (aim[i] - p.tilt[i]) * ease;
  }
  if (!reduced.matches) p.time += dt * p.lift;

  const still =
    Math.abs((p.on ? 1 : 0) - p.lift) < 0.003 &&
    Math.hypot(p.to[0] - p.at[0], p.to[1] - p.at[1]) < 0.2 &&
    Math.hypot(aim[0] - p.tilt[0], aim[1] - p.tilt[1]) < 0.004 &&
    Math.hypot(...p.speed) < 0.004;
  if (still && !p.on) {
    p.lift = 0;
    p.tilt = [0, 0];
  }
  if (p.hover === "depth") {
    p.body.style.transform = p.lift
      ? `perspective(900px) rotateX(${-p.tilt[1] * 7 * p.lift}deg) rotateY(${p.tilt[0] * 7 * p.lift}deg)`
      : "";
  }
  return still && !(p.on && p.kind === "cast" && !reduced.matches);
}

function frame(now: number) {
  raf = 0;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  for (const p of live) {
    if (settle(p, dt)) live.delete(p);
    draw(p);
  }
  if (live.size) wake();
}

function wake(p?: Pane) {
  if (p) live.add(p);
  if (raf) return;
  if (p) last = performance.now();
  raf = requestAnimationFrame(frame);
}

new MutationObserver(() => panes.forEach(draw)).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-theme"],
});

export function mountGlass(options: GlassOptions): () => void {
  const { host, body, slot, canvas } = options;
  const c = context();
  if (!c) return () => {};
  const p: Pane = {
    ...options,
    key: null,
    source: null,
    image: host.querySelector("img"),
    w: 0,
    h: 0,
    px: 1,
    near: false,
    on: false,
    lift: 0,
    time: 3,
    at: [0, 0],
    to: [0, 0],
    speed: [0, 0],
    tilt: [0, 0],
  };
  panes.add(p);

  const stop = new AbortController();
  const { signal } = stop;
  p.image?.addEventListener("load", () => void refresh(p), { signal });
  p.image?.addEventListener("error", () => delete host.dataset.glass, { signal });
  host.addEventListener(
    "pointermove",
    (e) => {
      if (!p.source || (reduced.matches && p.hover === "depth")) return;
      const r = host.getBoundingClientRect();
      p.to = [((e.clientX - r.left) / r.width) * p.w, ((e.clientY - r.top) / r.height) * p.h];
      if (!p.on) p.at = [...p.to];
      p.on = true;
      wake(p);
    },
    { signal },
  );
  host.addEventListener(
    "pointerleave",
    () => {
      if (!p.on) return;
      p.on = false;
      wake(p);
    },
    { signal },
  );

  const size = new ResizeObserver((entries) => {
    const entry = entries.find((e) => e.target === canvas);
    if (!entry) return draw(p);
    const dots = entry.devicePixelContentBoxSize[0];
    if (!dots.inlineSize || !dots.blockSize) return;
    p.w = entry.contentRect.width;
    p.h = entry.contentRect.height;
    p.px = dots.inlineSize / p.w;
    if (canvas.width !== dots.inlineSize || canvas.height !== dots.blockSize) {
      canvas.width = dots.inlineSize;
      canvas.height = dots.blockSize;
    }
    void refresh(p);
  });
  size.observe(canvas, { box: "device-pixel-content-box" });
  size.observe(slot);
  sight.observe(canvas);

  return () => {
    stop.abort();
    size.disconnect();
    sight.unobserve(canvas);
    panes.delete(p);
    live.delete(p);
    body.style.transform = "";
    if (p.key !== null) release(c.gl, p.key);
  };
}
