/**
 * Draws one season with WebGL2: the far picture (water, mist, stars), drifting
 * petals / leaves / snow, and the near branches and grass moving in the wind.
 *
 * The pictures are finished paintings; this file only makes them breathe. All
 * movement is worked out in the shaders from the time, so a frame costs the
 * CPU a handful of calls. It knows nothing about the page or the worker it
 * runs in (see sky-worker.ts).
 */

import type { SkyLook } from "./scenes";

/** Pictures reach this much past the screen edge, to have room to move. */
export const OVERSCAN = 1.025;

const COLS = 96;
const ROWS = 54;

const NOISE = 128;

const HEAD = `#version 300 es
precision highp float;
uniform float uTime, uGain;
uniform vec2 uFit, uShift;
uniform sampler2D uNoise;
`;

/**
 * The haze behind the page's text, for the last line of every picture shader.
 * It has the same shape as the two layers in season-sky.css, which do this for
 * the still picture, but costs next to nothing here.
 */
const HAZE = `
uniform vec3 uHaze;
uniform vec3 uVeil; // strength: at the sides, in the middle, everywhere
uniform vec4 uSides; // see Haze below, as shares of the width
uniform vec2 uMiddle;
uniform vec2 uTop;
uniform vec3 uRuler; // the sidebar, one over the width and the height, in pixels
float ramp(float x) { return clamp(x / .14, 0., 1.); }
vec4 hazy(vec4 c) {
  float x = gl_FragCoord.x * uRuler.y;
  float side = ramp(uSides.x - x)
    + min(clamp((x - uSides.y) / uSides.z, 0., 1.), ramp(uSides.w - x));
  float y = 1. - gl_FragCoord.y * uRuler.z;
  side *= clamp((y - uTop.x) / (uTop.y - uTop.x), 0., 1.);
  float middle = .34 * ramp(min(x - uMiddle.x, uMiddle.y - x));
  if (gl_FragCoord.x < uRuler.x) middle = .5 + .5 * middle;
  float clear = (1. - uVeil.x * side) * (1. - uVeil.y * middle) * (1. - uVeil.z);
  return vec4(mix(uHaze * c.a, c.rgb, clear), c.a);
}`;

/** The wind at a point of the picture: slow gusts crossing from the left. */
const WIND = `
vec2 windAt(vec2 p, float t) {
  float gust = textureLod(uNoise, vec2(p.x * .16 - t * .021, p.y * .05 + t * .003), 0.).r;
  float push = smoothstep(.28, .78, gust);
  float sway = sin(t * 1.05 + p.x * 7. + p.y * 4.) * .55
    + sin(t * 2.1 + p.x * 15. - p.y * 9.) * .22;
  return vec2(sway * (.45 + push * .9) + push * .75,
    sin(t * 1.6 + p.x * 12. + p.y * 5.) * .16 * (.4 + push));
}`;

const FAR_VS = `${HEAD}
out vec2 vUv;
void main() {
  vec2 c = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  vUv = .5 + (c * vec2(.5, -.5) - uShift) / uFit;
  gl_Position = vec4(c, 0., 1.);
}`;

const FAR_FS = `${HEAD}
uniform sampler2D uPicture, uMap;
uniform vec3 uMist, uGlint;
uniform vec4 uAir; // amounts: mist, water movement, light on ripples, twinkle
in vec2 vUv;
out vec4 color;
${HAZE}
void main() {
  // The map: mist, then water and the light on it (stars above the far shore).
  vec3 map = texture(uMap, vUv).rgb;
  bool lake = vUv.y > .59;
  float water = lake ? min(1., map.g * 2.) : 0.;
  float shine = lake ? max(0., map.g * 2. - 1.) : 0.;
  float depth = max(vUv.y - .6, .004);
  vec2 uv = vUv;
  // Water: rows slide past each other, wider apart the nearer they are.
  if (water > .02 && uAir.y > 0.) {
    float row = 1. / (depth + .035);
    vec2 a = texture(uNoise, vec2(vUv.x * 1.4 + uTime * .011, row * .24 - uTime * .019)).rg;
    vec2 b = texture(uNoise, vec2(vUv.x * 4.2 - uTime * .016, row * .61 + uTime * .031)).ba;
    vec2 wave = (a - .5) * 1.3 + (b - .5) * .7;
    uv += wave * vec2(1., .62) * water * uAir.y * (.12 + depth * 2.1) * uGain;
  }
  vec3 c = texture(uPicture, uv).rgb;
  // Mist: two slow sheets, thickest where the picture is far away.
  if (map.r > .01) {
    float m = texture(uNoise, vec2(vUv.x * .55 - uTime * .0042, vUv.y * 1.5)).r
      + texture(uNoise, vec2(vUv.x * 1.25 + uTime * .0065, vUv.y * 3.1 - uTime * .0016)).g - 1.;
    c = mix(c, uMist, clamp(map.r * m * uAir.x * uGain, 0., .5));
    c *= 1. + min(m, 0.) * map.r * uAir.x * .20 * uGain;
  }
  // Light on the ripples.
  if (uAir.z > 0. && shine > .02) {
    float row = 1. / (depth + .02);
    float s = texture(uNoise, vec2(vUv.x * 9. + uTime * .017, row * .9 - uTime * .035)).r
      * texture(uNoise, vec2(vUv.x * 13. - uTime * .027, row * 1.7 + uTime * .021)).b;
    c += uGlint * smoothstep(.30, .52, s) * shine * uAir.z * uGain;
  }
  // Stars flicker a little, each in its own time.
  if (uAir.w > 0. && !lake && map.g > .02) {
    float flicker = texture(uNoise, vUv * vec2(23., 13.) + uTime * vec2(.09, .06)).g - .5;
    c *= 1. + flicker * 1.5 * uAir.w * uGain * map.g;
  }
  color = hazy(vec4(c, 1.));
}`;

const NEAR_VS = `${HEAD}
uniform sampler2D uMap;
uniform float uSway;
in vec2 aAt;
out vec2 vUv;
${WIND}
void main() {
  float give = textureLod(uMap, aAt, 0.).b;
  vec2 p = aAt + windAt(aAt, uTime) * give * uSway * uGain * vec2(1., 1.78);
  vUv = aAt;
  vec2 c = (p - .5) * uFit + uShift;
  gl_Position = vec4(c.x * 2., -c.y * 2., 0., 1.);
}`;

const NEAR_FS = `${HEAD}
uniform sampler2D uPicture;
in vec2 vUv;
out vec4 color;
${HAZE}
void main() { color = hazy(texture(uPicture, vUv)); }`;

/**
 * Drifting things. Every one has four random numbers and no memory: where it
 * is follows from the time alone.
 *   kind 0  petals and leaves (from the sprite sheet)   1  snow
 *   kind 2  fireflies over the grass                    3  seeds in the light
 */
const BITS_VS = `${HEAD}
uniform vec4 uBits; // kind, fall speed, side drift, size (share of the height)
uniform float uAspect;
in vec2 aCorner;
in vec4 aSeed; // place, phase, depth, sprite
out vec2 vAt;
out vec4 vLook; // sprite, alpha, softness, shade
void main() {
  float near = aSeed.z, t = uTime + aSeed.y * 97.;
  int kind = int(uBits.x);
  vec2 at; float size = uBits.w * mix(.35, 1., near), alpha = 1., soft = .5, shade = 1.;
  mat2 turn = mat2(1.);
  if (kind == 2) {
    float side = step(.42, aSeed.x);
    at = vec2(mix(.02 + aSeed.x * .42, .82 + (aSeed.x - .42) * .28, side), .62 + aSeed.w * .32);
    at += vec2(sin(t * .21 + aSeed.w * 9.) * .5 + sin(t * .47) * .3, sin(t * .33 + aSeed.x * 11.) * .6 + sin(t * .71) * .25) * .045;
    float blink = sin(t * mix(.7, 1.3, aSeed.w));
    alpha = smoothstep(.05, .9, blink) * mix(.5, 1., near);
  } else {
    float speed = uBits.y * mix(.45, 1., near) * mix(.8, 1.2, aSeed.y);
    float fall = fract(aSeed.w * 7.31 + t * speed);
    float drift = sin(t * mix(.5, .9, aSeed.y) + aSeed.x * 20.) * .022 + sin(t * .23 + aSeed.w * 9.) * .03;
    at = vec2(fract(aSeed.x + uBits.z * t * mix(.5, 1., near) + drift) * 1.12 - .06, fall * 1.14 - .07);
    if (kind == 0) {
      float a = t * mix(.35, .9, aSeed.y) + aSeed.x * 40., flip = cos(t * mix(.8, 1.7, aSeed.w) + aSeed.y * 30.);
      turn = mat2(cos(a), sin(a), -sin(a), cos(a)) * mat2(1., 0., 0., sign(flip) * max(abs(flip), .36));
      shade = .84 + .16 * abs(flip);
      alpha = mix(.75, .96, near);
    } else if (kind == 1) {
      alpha = mix(.30, .82, near) * (near > .93 ? .42 : 1.);
      size *= near > .93 ? 2.4 : 1.;
      soft = near > .93 ? .0 : .35;
    } else {
      at.y = 1. - at.y;
      alpha = (.35 + .65 * abs(sin(t * .8 + aSeed.x * 9.))) * mix(.35, .8, near);
      soft = .1;
    }
  }
  vAt = aCorner;
  vLook = vec4(floor(aSeed.w * 3.999), alpha * uGain, soft, shade);
  vec2 p = at + uShift * mix(1., 1.7, near) + turn * aCorner * size * vec2(1. / uAspect, 1.);
  gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.);
}`;

const BITS_FS = `${HEAD}
uniform sampler2D uSprites;
uniform vec4 uBits;
uniform vec3 uTint;
in vec2 vAt;
in vec4 vLook;
out vec4 color;
${HAZE}
void main() {
  if (uBits.x < .5) {
    vec4 s = texture(uSprites, vec2((vLook.x + .5 + vAt.x * .48) * .25, .5 + vAt.y * .48));
    color = hazy(vec4(s.rgb * uTint * vLook.w, s.a) * vLook.y);
    return;
  }
  float d = length(vAt);
  float a = smoothstep(1., vLook.z, d) * vLook.y;
  if (uBits.x > 1.5 && uBits.x < 2.5) {
    // A firefly: a hot point in a soft halo, added to what is behind it.
    float glow = (smoothstep(.22, .0, d) * 1.4 + pow(max(0., 1. - d), 3.) * .55) * vLook.y;
    color = vec4(uTint * glow, 0.);
  } else if (uBits.x > 2.5) color = vec4(uTint * a, 0.);
  else color = vec4(uTint * a, a);
  color = hazy(color);
}`;

/** The old season dissolving like mist over the new one. */
const FADE_VS = `${HEAD}
out vec2 vUv;
void main() {
  vec2 c = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  vUv = c * .5 + .5;
  gl_Position = vec4(c, 0., 1.);
}`;
const FADE_FS = `${HEAD}
uniform sampler2D uPicture;
uniform float uFade;
in vec2 vUv;
out vec4 color;
void main() {
  float n = texture(uNoise, vUv * vec2(.9, .7)).r * .82 + texture(uNoise, vUv * vec2(2.3, 1.7) + .3).g * .18;
  // Every place has its own moment, but takes its time about it.
  float gone = clamp((uFade * 1.9 - smoothstep(.2, .8, n)) / .9, 0., 1.);
  color = vec4(texture(uPicture, vUv).rgb, 1.) * (1. - gone * gone * (3. - 2. * gone));
}`;

/**
 * The haze behind the page's text (season-sky.css decides how much). Places are
 * shares of the picture's width; every edge is soft, .14 wide.
 */
export type Haze = {
  colour: number[];
  /** Strength at the sides, in the middle and everywhere, 0 to 1. */
  veil: number[];
  /** The left side ends; the right one begins, is full after, and ends. */
  sides: number[];
  /** The middle begins and ends. */
  middle: number[];
  /** Going down, the sides begin and are full after (shares of the height). */
  top: number[];
  /** Width of the sidebar. */
  under: number;
};

type Program = {
  program: WebGLProgram;
  at: Record<string, WebGLUniformLocation | null>;
};

export type ScenePictures = {
  far: ImageBitmap;
  near: ImageBitmap;
  map: ImageBitmap;
  sprites: ImageBitmap | null;
  /** Which cells of the near picture hold anything (COLS x ROWS). */
  cells: Uint8Array;
};

type Scene = {
  look: SkyLook;
  far: WebGLTexture;
  near: WebGLTexture;
  map: WebGLTexture;
  sprites: WebGLTexture | null;
  index: WebGLBuffer;
  indexCount: number;
  behind: number;
  infront: number;
  size: [number, number];
};

/** Four different smooth, tiling noises, one per colour channel. */
function noisePixels(): Uint8Array<ArrayBuffer> {
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const out = new Uint8Array(NOISE * NOISE * 4);
  for (let ch = 0; ch < 4; ch++) {
    const sum = new Float32Array(NOISE * NOISE);
    let low = 9;
    let high = -9;
    for (let octave = 0; octave < 4; octave++) {
      const n = 4 << octave;
      const grid = Float32Array.from({ length: n * n }, random);
      const step = NOISE / n;
      for (let y = 0; y < NOISE; y++)
        for (let x = 0; x < NOISE; x++) {
          const gx = Math.floor(x / step);
          const gy = Math.floor(y / step);
          const ease = (v: number) => v * v * (3 - 2 * v);
          const u = ease(x / step - gx);
          const v = ease(y / step - gy);
          const at = (i: number, j: number) => grid[(j % n) * n + (i % n)];
          const top = at(gx, gy) * (1 - u) + at(gx + 1, gy) * u;
          const foot = at(gx, gy + 1) * (1 - u) + at(gx + 1, gy + 1) * u;
          sum[y * NOISE + x] += (top * (1 - v) + foot * v) * 0.5 ** octave;
        }
    }
    for (const v of sum) {
      low = Math.min(low, v);
      high = Math.max(high, v);
    }
    sum.forEach((v, i) => {
      out[i * 4 + ch] = Math.round(((v - low) / (high - low)) * 255);
    });
  }
  return out;
}

export const GRID = { cols: COLS, rows: ROWS };

export class SkyGl {
  private gl: WebGL2RenderingContext;
  private programs: Record<"far" | "near" | "bits" | "fade", Program>;
  private noise: WebGLTexture;
  private grid: WebGLBuffer;
  private corners: WebGLBuffer;
  private seeds: WebGLBuffer;
  private empty: WebGLVertexArrayObject;
  private scene: Scene | null = null;
  private old: { texture: WebGLTexture; from: number; ms: number } | null =
    null;
  private started = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.programs = {
      far: this.link(FAR_VS, FAR_FS),
      near: this.link(NEAR_VS, NEAR_FS),
      bits: this.link(BITS_VS, BITS_FS),
      fade: this.link(FADE_VS, FADE_FS),
    };
    this.noise = this.texture(gl.REPEAT);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA,
      NOISE,
      NOISE,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      noisePixels()
    );
    const points = new Float32Array((COLS + 1) * (ROWS + 1) * 2);
    for (let y = 0, i = 0; y <= ROWS; y++)
      for (let x = 0; x <= COLS; x++) {
        points[i++] = x / COLS;
        points[i++] = y / ROWS;
      }
    this.grid = this.buffer(gl.ARRAY_BUFFER, points);
    this.corners = this.buffer(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])
    );
    let seed = 41;
    const seeds = Float32Array.from({ length: 256 * 4 }, () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    });
    this.seeds = this.buffer(gl.ARRAY_BUFFER, seeds);
    this.empty = gl.createVertexArray()!;
    gl.disable(gl.DEPTH_TEST);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** Put a season up. The one on screen dissolves into it over `ms`. */
  show(look: SkyLook, pictures: ScenePictures, now: number, ms: number) {
    const gl = this.gl;
    this.dropOld();
    if (this.scene && ms > 0) {
      const texture = this.texture(gl.CLAMP_TO_EDGE);
      gl.copyTexImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGB,
        0,
        0,
        gl.drawingBufferWidth,
        gl.drawingBufferHeight,
        0
      );
      this.old = { texture, from: now, ms };
    }
    if (!this.scene) this.started = now;
    this.dropScene();
    // Read now: a picture that has gone to the graphics chip is closed.
    const size: [number, number] = [pictures.far.width, pictures.far.height];
    const list: number[] = [];
    pictures.cells.forEach((used, cell) => {
      if (!used) return;
      const a = Math.floor(cell / COLS) * (COLS + 1) + (cell % COLS);
      list.push(a, a + 1, a + COLS + 1, a + 1, a + COLS + 2, a + COLS + 1);
    });
    this.scene = {
      look,
      far: this.picture(pictures.far),
      near: this.picture(pictures.near),
      map: this.picture(pictures.map),
      sprites: pictures.sprites && this.picture(pictures.sprites),
      index: this.buffer(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(list)),
      indexCount: list.length,
      behind: Math.round(look.bits.count * (1 - look.bits.infront)),
      infront: Math.round(look.bits.count * look.bits.infront),
      size,
    };
  }

  /**
   * Draw the season at `now` (ms); `x`, `y` lean the view (-1 to 1). `wind` is
   * how much everything moves: 0 is exactly the still painting, 1 all of it.
   */
  draw(now: number, x: number, y: number, haze: Haze, wind: number) {
    const { gl, scene } = this;
    if (!scene) return;
    const W = gl.drawingBufferWidth;
    const H = gl.drawingBufferHeight;
    gl.viewport(0, 0, W, H);
    const [iw, ih] = scene.size;
    const cover = Math.max(W / iw, H / ih) * OVERSCAN;
    const fit: [number, number] = [(iw * cover) / W, (ih * cover) / H];
    const room = (OVERSCAN - 1) / 2;
    const lean = (share: number): [number, number] => [
      -x * room * share,
      -y * room * share * 0.6,
    ];
    const since = (now - this.started) / 1000;
    const common = (p: Program, shift: [number, number]) => {
      gl.useProgram(p.program);
      gl.uniform1f(p.at.uTime, since + 40);
      gl.uniform1f(p.at.uGain, wind);
      gl.uniform2f(p.at.uFit, ...fit);
      gl.uniform2f(p.at.uShift, ...shift);
      gl.uniform3fv(p.at.uHaze, haze.colour);
      gl.uniform3fv(p.at.uVeil, haze.veil);
      gl.uniform4fv(p.at.uSides, haze.sides);
      gl.uniform2fv(p.at.uMiddle, haze.middle);
      gl.uniform2fv(p.at.uTop, haze.top);
      gl.uniform3f(p.at.uRuler, haze.under * W, 1 / W, 1 / H);
      this.bind(p, "uNoise", 0, this.noise);
    };
    const { look } = scene;

    gl.disable(gl.BLEND);
    const far = this.programs.far;
    common(far, lean(0.3));
    this.bind(far, "uPicture", 1, scene.far);
    this.bind(far, "uMap", 2, scene.map);
    gl.uniform3f(far.at.uMist, ...look.mist);
    gl.uniform3f(far.at.uGlint, ...look.glint);
    gl.uniform4f(far.at.uAir, ...look.air);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    this.bits(scene, common, lean(0.5), 0, scene.behind, W / H);

    const near = this.programs.near;
    common(near, lean(0.9));
    this.bind(near, "uPicture", 1, scene.near);
    this.bind(near, "uMap", 2, scene.map);
    gl.uniform1f(near.at.uSway, look.sway);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.grid);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 0);
    gl.disableVertexAttribArray(1);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, scene.index);
    gl.drawElements(gl.TRIANGLES, scene.indexCount, gl.UNSIGNED_SHORT, 0);

    this.bits(scene, common, lean(1), scene.behind, scene.infront, W / H);

    if (this.old) {
      const share = (now - this.old.from) / this.old.ms;
      if (share >= 1) this.dropOld();
      else {
        const fade = this.programs.fade;
        common(fade, [0, 0]);
        this.bind(fade, "uPicture", 1, this.old.texture);
        gl.uniform1f(fade.at.uFade, share * (0.6 + 0.4 * share));
        gl.bindVertexArray(this.empty);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      }
    }
  }

  /** True while an old season is still dissolving. */
  get fading() {
    return this.old !== null;
  }

  dispose() {
    this.dropOld();
    this.dropScene();
    this.gl.getExtension("WEBGL_lose_context")?.loseContext();
  }

  private bits(
    scene: Scene,
    common: (p: Program, shift: [number, number]) => void,
    shift: [number, number],
    first: number,
    count: number,
    aspect: number
  ) {
    if (!count) return;
    const { gl } = this;
    const p = this.programs.bits;
    const { bits } = scene.look;
    common(p, shift);
    gl.uniform4f(p.at.uBits, bits.kind, bits.fall, bits.drift, bits.size);
    gl.uniform3f(p.at.uTint, ...bits.tint);
    gl.uniform1f(p.at.uAspect, aspect);
    if (scene.sprites) this.bind(p, "uSprites", 1, scene.sprites);
    gl.bindVertexArray(this.empty);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.vertexAttribDivisor(0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.seeds);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, first * 16);
    gl.vertexAttribDivisor(1, 1);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
  }

  private bind(p: Program, name: string, unit: number, t: WebGLTexture) {
    const { gl } = this;
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.uniform1i(p.at[name], unit);
  }

  private link(vs: string, fs: string): Program {
    const { gl } = this;
    const program = gl.createProgram()!;
    const shaders = (
      [
        [gl.VERTEX_SHADER, vs],
        [gl.FRAGMENT_SHADER, fs],
      ] as const
    ).map(([type, source]) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      return shader;
    });
    // Attribute 0 must always be in use, so the places are fixed by hand.
    gl.bindAttribLocation(
      program,
      0,
      vs.includes("aCorner") ? "aCorner" : "aAt"
    );
    gl.bindAttribLocation(program, 1, "aSeed");
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw new Error(
        shaders.map((s) => gl.getShaderInfoLog(s)).join("\n") ||
          gl.getProgramInfoLog(program) ||
          "link failed"
      );
    shaders.forEach((s) => gl.deleteShader(s));
    const at: Program["at"] = {};
    const n = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < n; i++) {
      const { name } = gl.getActiveUniform(program, i)!;
      at[name] = gl.getUniformLocation(program, name);
    }
    return { program, at };
  }

  private buffer(target: number, data: Float32Array | Uint16Array) {
    const { gl } = this;
    const b = gl.createBuffer()!;
    gl.bindVertexArray(null);
    gl.bindBuffer(target, b);
    gl.bufferData(target, data as Float32Array<ArrayBuffer>, gl.STATIC_DRAW);
    return b;
  }

  private texture(wrap: number) {
    const { gl } = this;
    const t = gl.createTexture()!;
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  private picture(image: ImageBitmap) {
    const { gl } = this;
    const t = this.texture(gl.CLAMP_TO_EDGE);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    image.close();
    return t;
  }

  private dropOld() {
    if (this.old) this.gl.deleteTexture(this.old.texture);
    this.old = null;
  }

  private dropScene() {
    const { gl, scene } = this;
    if (!scene) return;
    for (const t of [scene.far, scene.near, scene.map, scene.sprites])
      if (t) gl.deleteTexture(t);
    gl.deleteBuffer(scene.index);
    this.scene = null;
  }
}
