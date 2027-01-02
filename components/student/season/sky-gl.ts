/**
 * Draws one season with WebGL2: the painting, and in front of it petals,
 * leaves, snow or fireflies.
 *
 * The painting is finished; this file only makes it breathe. A small map of
 * the same view says what each place is (see cook/seasons-v2): the water
 * ripples, leaves and grass give in the wind, mist drifts, stars and lanterns
 * flicker, and land, jetty and boathouse stand still. All movement is worked
 * out in the shaders from the time, so a frame costs the CPU a handful of
 * calls. It knows nothing about the page or the worker it runs in (see
 * sky-worker.ts).
 */

import type { Mood } from "./mood";
import { LAMPS, type SkyLook } from "./scenes";

/**
 * Where the painting is held when the window has another shape: right of the
 * middle, so that boathouse, jetty and boat stay in view. The same as
 * background-position in season-sky.css.
 */
export const FOCUS = [0.9, 0.45] as const;
/** Height of the far shore in the painting. */
const HORIZON = 0.56;
/** Below this there is no mist: the map's first channel holds the boat. */
const FOREGROUND = 0.69;

const NOISE = 128;

const HEAD = `#version 300 es
precision highp float;
uniform float uTime, uGain;
uniform vec2 uFit, uOff; // size and place of the painting, in windows
uniform sampler2D uNoise;
const float HORIZON = ${HORIZON};
`;

/**
 * Where the haze behind the page's text lies, in shares of the window: it
 * grows from `from` down to `to`, and is less or more in an oval corner. The
 * same as the gradients of .st-season::after in season-sky.css.
 */
export const HAZE_AT = {
  from: 0.26,
  to: 0.42,
  oval: { x: 1, y: 0.84, width: 0.31, height: 0.26, inner: 0.7 },
} as const;
const { from, to, oval } = HAZE_AT;
const f = (n: number) => n.toFixed(4);

/** For the last line of every picture shader. */
const HAZE = `
uniform vec3 uHaze;
uniform vec4 uVeil; // strength: in the sky, on the lake, behind the sidebar; how clear the oval is (below 0: how much more)
uniform vec3 uRuler; // the sidebar in pixels, one over the width and the height
vec4 hazy(vec4 c) {
  vec2 p = vec2(gl_FragCoord.x * uRuler.y, 1. - gl_FragCoord.y * uRuler.z);
  float veil = mix(uVeil.x, uVeil.y, clamp((p.y - ${f(from)}) / ${f(to - from)}, 0., 1.));
  float away = length((p - vec2(${f(oval.x)}, ${f(oval.y)})) / vec2(${f(oval.width)}, ${f(oval.height)}));
  float inside = 1. - clamp((away - ${f(oval.inner)}) / ${f(1 - oval.inner)}, 0., 1.);
  veil *= 1. - inside * max(uVeil.w, 0.);
  float clear = (1. - veil) * (1. - inside * max(-uVeil.w, 0.)) * (gl_FragCoord.x < uRuler.x ? 1. - uVeil.z : 1.);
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

const PICTURE_VS = `${HEAD}
out vec2 vUv;
void main() {
  vec2 c = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
  vUv = (.5 + c * vec2(.5, -.5) - uOff) / uFit;
  gl_Position = vec4(c, 0., 1.);
}`;

const PICTURE_FS = `${HEAD}
uniform sampler2D uPicture, uMap;
uniform vec3 uMist, uGlint;
uniform vec4 uAir; // amounts: mist, water movement, light on ripples, twinkle
uniform vec2 uBoat; // its middle
uniform vec4 uLamps; // the lantern and the window
uniform vec3 uMove; // how far leaves give, how far the boat bobs, lamp flicker
uniform vec3 uLight; // of the hour
uniform vec2 uDull; // rain: how grey it gets, and how light that grey is
in vec2 vUv;
out vec4 color;
${WIND}
${HAZE}
float lamp(vec2 at, float beat) {
  vec2 d = (vUv - at) * vec2(1.78, 1.);
  return exp(-dot(d, d) * 90.) * (texture(uNoise, vec2(uTime * .11, beat)).r - .5);
}
void main() {
  // The map: mist (in the foreground: the boat); water and the light on it
  // (above the far shore: stars); leaves and grass.
  vec4 map = texture(uMap, vUv);
  float boat = vUv.y > ${f(FOREGROUND)} ? map.r : 0.;
  float mist = map.r - boat;
  bool lake = vUv.y > HORIZON;
  float water = lake ? min(1., map.g * 2.) : 0.;
  float shine = lake ? max(0., map.g * 2. - 1.) : 0.;
  float depth = max(vUv.y - HORIZON, .004);
  vec2 uv = vUv;
  if (map.b > .004)
    uv -= windAt(vUv, uTime) * map.b * uMove.x * uGain * vec2(1., 1.78);
  // Water: rows slide past each other, wider apart the nearer they are.
  float swell = 1.;
  if (water > .02 && uAir.y > 0.) {
    float row = 1. / (depth + .05);
    vec2 a = texture(uNoise, vec2(vUv.x * 1.4 + uTime * .011, row * .24 - uTime * .019)).rg;
    vec2 b = texture(uNoise, vec2(vUv.x * 4.2 - uTime * .016, row * .61 + uTime * .031)).ba;
    vec2 wave = (a - .5) * 1.3 + (b - .5) * .7;
    uv += wave * vec2(1., .62) * water * uAir.y * (.12 + depth * 1.9) * uGain;
    // The side of a ripple that faces the sky is a little lighter.
    swell += wave.y * water * uAir.y * 34. * smoothstep(0., .08, depth) * uGain;
  }
  // The boat rises, falls and leans a little.
  if (boat * uMove.y > 0.)
    uv -= boat * uMove.y * uGain * vec2((vUv.y - uBoat.y) * 3. * sin(uTime * .61),
      sin(uTime * .53) * .6 + sin(uTime * .87 + 1.) * .4 + (vUv.x - uBoat.x) * 7. * sin(uTime * .61));
  vec3 c = texture(uPicture, uv).rgb * swell;
  // Mist: two slow sheets, thickest where the picture is far away.
  if (mist > .01) {
    float m = texture(uNoise, vec2(vUv.x * .55 - uTime * .0042, vUv.y * 1.5)).r
      + texture(uNoise, vec2(vUv.x * 1.25 + uTime * .0065, vUv.y * 3.1 - uTime * .0016)).g - 1.;
    c = mix(c, uMist, clamp(mist * m * uAir.x * uGain, 0., .5));
    c *= 1. + min(m, 0.) * mist * uAir.x * .20 * uGain;
  }
  // Light on the ripples. On ice it hardly travels, it only glints.
  if (uAir.z > 0. && shine > .02) {
    float row = 1. / (depth + .03);
    float t = uTime * (uAir.y > 0. ? 1. : .3);
    float s = texture(uNoise, vec2(vUv.x * 9. + t * .017, row * .9 - t * .035)).r
      * texture(uNoise, vec2(vUv.x * 13. - t * .027, row * 1.7 + t * .021)).b;
    c += uGlint * smoothstep(.30, .52, s) * shine * uAir.z * uGain;
  }
  // Stars flicker a little, each in its own time.
  if (uAir.w > 0. && !lake && map.g > .02) {
    float flicker = texture(uNoise, vUv * vec2(23., 13.) + uTime * vec2(.09, .06)).g - .5;
    // Only the star itself, not the sky around it.
    c *= 1. + flicker * 1.8 * uAir.w * uGain * map.g * smoothstep(.45, .7, c.b);
  }
  if (uMove.z > 0.)
    c *= 1. + (lamp(uLamps.xy, .2) + lamp(uLamps.zw, .7)) * uMove.z * uGain;
  c = mix(c * uLight, vec3(dot(c, vec3(.2126, .7152, .0722)) * .8 + uDull.y), uDull.x);
  color = hazy(vec4(c, 1.));
}`;

/**
 * Drifting things. Every one has four random numbers and no memory: where it
 * is follows from the time alone. They live in the painting, not on the
 * screen: petals come from the tree, fireflies keep to the banks.
 *   kind 0  petals and leaves (from the sprite sheet): loosened from the tree,
 *           carried over the lake, afloat for a few seconds
 *   kind 1  snow                       kind 2  fireflies
 *   kind 3  seeds rising from the grass
 *   kind 4  the ring a petal leaves on the water
 *   kind 5  rain                       kind 6  the rings it leaves
 *   kind 7  festival lamps on roof and jetty
 *   kind 8  clay lamps afloat
 */
const BITS_VS = `${HEAD}
uniform sampler2D uMap;
uniform vec4 uBits; // kind, speed, side drift, size (share of the height)
uniform float uAspect;
uniform vec3 uLamp[3];
in vec2 aCorner;
in vec4 aSeed;
out vec2 vAt, vUv;
out vec4 vLook; // sprite, alpha, softness, shade
flat out vec3 vTint;
${WIND}
// A string of lamps hangs a little between its two ends.
vec2 hang(vec2 a, vec2 b, float u, float sag) {
  return mix(a, b, u) + vec2(0., sag * 4. * u * (1. - u));
}
void main() {
  int kind = int(uBits.x);
  vTint = uLamp[gl_InstanceID % 3];
  vec4 r = aSeed;
  float near = r.z, t = uTime + r.y * 97.;
  vec2 at, flat_ = vec2(1.);
  float size = uBits.w * mix(.35, 1., near), alpha = 1., soft = .5, shade = 1.;
  mat2 turn = mat2(1.);
  if (kind == 1) {
    float speed = uBits.y * mix(.45, 1., near) * mix(.8, 1.2, r.y);
    // Gusts carry them all the same way; each wanders a little on its own.
    float drift = (textureLod(uNoise, vec2(uTime * .006, .37), 0.).g - .5) * .22 * mix(.5, 1., near)
      + (textureLod(uNoise, vec2(t * .018, r.x), 0.).b - .5) * .09 + sin(t * mix(.9, 1.6, r.y)) * .0022;
    at = vec2(fract(r.x + uBits.z * t * mix(.5, 1., near) + drift) * 1.12 - .06,
      fract(r.w * 7.31 + t * speed) * 1.14 - .07);
    at.x += windAt(at, uTime).x * .006 * near;
    // A few big soft flakes right in front of us.
    bool close = near > .93;
    alpha = mix(.30, .82, near) * (close ? .42 : 1.);
    size *= close ? 2.4 : 1.;
    soft = close ? 0. : .35;
  } else if (kind == 2) {
    at = r.x < .5 ? vec2(.01 + r.x * .48, .70 + r.w * .26) : vec2(.72 + r.x * .28, .70 + r.w * .22);
    at += vec2(sin(t * .21 + r.w * 9.) * .5 + sin(t * .47) * .3,
      sin(t * .33 + r.x * 11.) * .6 + sin(t * .71) * .25) * .04;
    // Lit for a while, dark for a while, no two alike.
    float lit = textureLod(uNoise, vec2(t * .045, r.x), 0.).r;
    alpha = smoothstep(.45, .66, lit) * (.75 + .25 * sin(t * mix(2., 3.4, r.w))) * mix(.5, 1., near);
  } else if (kind == 5) {
    float fall = fract(r.w * 5.17 + t * mix(.75, 1.15, near));
    at = vec2(fract(r.x + .31 * floor(r.w * 5.17 + t * mix(.75, 1.15, near))) * 1.1 - .02 - fall * .05, fall * 1.1 - .05);
    flat_ = vec2(.045, mix(.55, 1., near));
    turn = mat2(1., 0., -.06, 1.);
    alpha = mix(.12, .30, near);
    soft = 0.;
  } else if (kind == 6) {
    float age = t * mix(.5, .9, r.z) + r.w;
    vec2 q = fract(r.xy + floor(age) * vec2(.7549, .5698));
    age = fract(age);
    at = vec2(q.x, mix(.60, .99, q.y * q.y));
    size *= (.25 + age) * mix(.4, 1., q.y);
    flat_.y = .28;
    alpha = (1. - age) * step(.2, textureLod(uMap, at, 0.).g);
  } else if (kind == 7) {
    int i = gl_InstanceID;
    at = i < 8 ? hang(vec2(.859, .592), vec2(.921, .476), float(i) / 7., .004)
      : i < 15 ? hang(vec2(.921, .476), vec2(.990, .588), float(i - 7) / 7., .004)
      : hang(vec2(.709, .668), vec2(.882, .662), float(i - 15) / 12., .022);
    alpha = .78 + .22 * sin(uTime * mix(.5, 1.3, r.y) + r.x * 20.);
  } else if (kind == 8) {
    at = vec2(.24 + r.x * .42, mix(.64, .93, r.w));
    at += vec2(sin(uTime * .06 + r.y * 20.) * .012, sin(uTime * .09 + r.x * 20.) * .003);
    size *= mix(.45, 1., r.w);
    alpha = (.75 + .25 * textureLod(uNoise, vec2(t * .13, r.x), 0.).r) * step(.45, textureLod(uMap, at, 0.).g);
  } else {
    // One life after the other, each time from another twig.
    float life = mix(.8, 1.25, r.y) / uBits.y;
    float age = uTime / life + r.w * 7.;
    r = fract(aSeed + floor(age) * vec4(.7549, .5698, .6180, .3820));
    age = fract(age);
    near = r.z;
    size = uBits.w * mix(.4, 1., near);
    if (kind == 3) {
      at = r.x < .6 ? vec2(.02 + r.x * .32, .84) : vec2(.55 + r.x * .42, .86);
      at += vec2(uBits.z * age * (.5 + r.y) + sin(t * .5) * .012, -.34 * age * (.5 + r.w) + sin(t * .7) * .008);
      alpha = sin(age * 3.1416) * mix(.35, .8, near);
      soft = .1;
    } else {
      const float LAND = .74;
      float u = min(age / LAND, 1.);
      vec2 from = r.w < .6 ? vec2(r.x * .36 - .02, .03) : vec2(r.x * .17 - .02, .12 + r.w * .34);
      float foot = mix(.62, .96, near * near);
      // It rocks from side to side and sinks fastest in the middle of a swing.
      float rock = t * mix(.9, 1.7, r.y);
      at = vec2(from.x + uBits.z * (.25 + r.y) * pow(u, 1.2), mix(from.y, foot, u));
      at += vec2(sin(rock) * .02, cos(rock * 2.) * .008) * (1. - u * u) * smoothstep(0., .1, u);
      at.x += windAt(at, uTime).x * .008 * (1. - u);
      bool wet = textureLod(uMap, at, 0.).g > .2;
      float since = (age - LAND) * life;
      if (kind == 4) {
        size = .005 + .011 * since;
        flat_.y = .28;
        alpha = wet && since > 0. ? max(0., 1. - since / 2.4) * .5 : 0.;
      } else {
        float a = t * mix(.35, .9, r.y) + r.x * 40. + sin(rock) * .5, flip = cos(rock + r.w * 9.);
        float lying = smoothstep(.97, 1., u);
        turn = mat2(cos(a), sin(a), -sin(a), cos(a)) * mat2(1., 0., 0., mix(sign(flip) * max(abs(flip), .36), 1., lying));
        flat_.y = mix(1., .36, lying);
        shade = mix(.84 + .16 * abs(flip), .9, lying);
        at.x += .004 * max(since, 0.);
        alpha = mix(.75, .96, near) * smoothstep(0., .06, u)
          * (wet ? smoothstep(1., .93, age) : 1. - smoothstep(.96, 1., u));
      }
    }
  }
  vAt = aCorner;
  vLook = vec4(floor(aSeed.w * 3.999), alpha * uGain, soft, shade);
  vec2 p = at * uFit + uOff + turn * aCorner * flat_ * size * vec2(1. / uAspect, 1.);
  vUv = (p - uOff) / uFit;
  gl_Position = vec4(p.x * 2. - 1., 1. - p.y * 2., 0., 1.);
}`;

const BITS_FS = `${HEAD}
uniform sampler2D uSprites, uMap;
uniform vec4 uBits;
uniform vec3 uTint;
uniform float uBehind; // these pass behind leaves and grass
in vec2 vAt, vUv;
in vec4 vLook;
flat in vec3 vTint;
out vec4 color;
${HAZE}
void main() {
  float d = length(vAt);
  float seen = vLook.y * (1. - uBehind * smoothstep(.25, .7, texture(uMap, vUv).a));
  if (uBits.x < .5) {
    vec4 s = texture(uSprites, vec2((vLook.x + .5 + vAt.x * .48) * .25, .5 + vAt.y * .48));
    color = vec4(s.rgb * uTint * vTint * vLook.w, s.a) * seen;
  } else if (uBits.x < 1.5) color = vec4(uTint, 1.) * smoothstep(1., vLook.z, d) * seen;
  else if (uBits.x < 2.5) {
    // A firefly: a hot point in a soft halo, added to what is behind it.
    float glow = smoothstep(.22, .0, d) * 1.4 + pow(max(0., 1. - d), 3.) * .55;
    color = vec4(uTint * glow * seen, 0.);
  } else if (uBits.x < 3.5) color = vec4(uTint * smoothstep(1., vLook.z, d) * seen, 0.);
  else if (uBits.x > 6.5) {
    // A lamp: its point, its glow, and on the water its gleam below it.
    float glow = smoothstep(.16, .04, d) * 1.1 + pow(max(0., 1. - d), 3.) * .5;
    if (uBits.x > 7.5) glow += smoothstep(.12, .0, abs(vAt.x)) * smoothstep(1., .1, vAt.y) * step(0., vAt.y) * .35;
    color = vec4(mix(vTint, vec3(1., .95, .85), smoothstep(.12, .0, d) * .6) * glow * vLook.y, 0.);
  } else if (uBits.x > 4.5 && uBits.x < 5.5)
    color = vec4(uTint, 1.) * (1. - abs(vAt.x)) * (1. - vAt.y * vAt.y) * seen;
  else color = vec4(vec3(.6), .25) * smoothstep(.16, .0, abs(d - .8)) * seen;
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

/** The haze behind the page's text (season-sky.css decides how much). */
export type Haze = {
  colour: number[];
  /** Strength in the sky, on the lake, behind the sidebar; how clear the oval is (below 0: how
   *  much more haze it gets). */
  veil: number[];
  /** Width of the sidebar, as a share. */
  rail: number;
};

type Program = {
  program: WebGLProgram;
  at: Record<string, WebGLUniformLocation | null>;
};

export type ScenePictures = {
  picture: ImageBitmap;
  map: ImageBitmap;
  sprites: ImageBitmap | null;
};

type Scene = {
  look: SkyLook;
  picture: WebGLTexture;
  map: WebGLTexture;
  sprites: WebGLTexture | null;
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

export class SkyGl {
  private gl: WebGL2RenderingContext;
  private programs: Record<"picture" | "bits" | "fade", Program>;
  private noise: WebGLTexture;
  private corners: WebGLBuffer;
  private seeds: WebGLBuffer;
  private empty: WebGLVertexArrayObject;
  private scene: Scene | null = null;
  private old: { texture: WebGLTexture; from: number; ms: number } | null =
    null;
  private started = 0;
  /** The hour, the weather and the feast (mood.ts). */
  mood: Mood | null = null;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.programs = {
      picture: this.link(PICTURE_VS, PICTURE_FS),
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
    this.corners = this.buffer(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]));
    let seed = 41;
    const seeds = Float32Array.from({ length: 256 * 4 }, () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    });
    this.seeds = this.buffer(seeds);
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
    const size: [number, number] = [
      pictures.picture.width,
      pictures.picture.height,
    ];
    this.scene = {
      look,
      picture: this.picture(pictures.picture),
      map: this.picture(pictures.map),
      sprites: pictures.sprites && this.picture(pictures.sprites),
      behind: Math.round(look.bits.count * (1 - look.bits.infront)),
      infront: Math.round(look.bits.count * look.bits.infront),
      size,
    };
  }

  /**
   * Draw the season at `now` (ms). `wind` is how much everything moves: 0 is
   * exactly the still painting, 1 all of it.
   */
  draw(now: number, haze: Haze, wind: number) {
    const { gl, scene } = this;
    if (!scene) return;
    const W = gl.drawingBufferWidth;
    const H = gl.drawingBufferHeight;
    gl.viewport(0, 0, W, H);
    const [iw, ih] = scene.size;
    const cover = Math.max(W / iw, H / ih);
    const fit: [number, number] = [(iw * cover) / W, (ih * cover) / H];
    const since = (now - this.started) / 1000;
    const common = (p: Program) => {
      gl.useProgram(p.program);
      gl.uniform1f(p.at.uTime, since + 40);
      gl.uniform1f(p.at.uGain, wind);
      gl.uniform2f(p.at.uFit, ...fit);
      gl.uniform2f(p.at.uOff, FOCUS[0] * (1 - fit[0]), FOCUS[1] * (1 - fit[1]));
      gl.uniform3fv(p.at.uHaze, haze.colour);
      gl.uniform4fv(p.at.uVeil, haze.veil);
      gl.uniform3f(p.at.uRuler, haze.rail * W, 1 / W, 1 / H);
      this.bind(p, "uNoise", 0, this.noise);
    };
    const { look } = scene;

    gl.disable(gl.BLEND);
    const { picture } = this.programs;
    common(picture);
    this.bind(picture, "uPicture", 1, scene.picture);
    this.bind(picture, "uMap", 2, scene.map);
    gl.uniform3f(picture.at.uMist, ...look.mist);
    gl.uniform3f(picture.at.uGlint, ...look.glint);
    const { mood } = this;
    const [mist, ...rest] = look.air;
    const thick =
      mood?.weather === "mist" ? 1.9 : mood?.weather === "rain" ? 1.3 : 1;
    gl.uniform4f(picture.at.uAir, mist * thick, ...rest);
    gl.uniform3f(picture.at.uLight, ...(mood?.light ?? [1, 1, 1]));
    // By day rain turns the picture to a light grey, never a darker one.
    const rain = mood?.weather === "rain";
    const day = look.flicker === 0;
    gl.uniform2f(
      picture.at.uDull,
      rain ? (day ? 0.66 : 0.42) : 0,
      day ? 0.24 : 0
    );
    gl.uniform2f(picture.at.uBoat, ...look.boat);
    gl.uniform4f(picture.at.uLamps, ...LAMPS);
    gl.uniform3f(picture.at.uMove, look.sway, look.bob, look.flicker);
    gl.bindVertexArray(this.empty);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.enable(gl.BLEND);
    const { kind } = look.bits;
    // Petals, leaves and fireflies stay away when it rains.
    const count = rain ? 0 : look.bits.count;
    // First the rings on the water, then who made them.
    if (kind === 0) this.bits(scene, common, 4, 0, count, W / H);
    if (count) {
      this.bits(scene, common, kind, 0, scene.behind, W / H);
      this.bits(scene, common, kind, scene.behind, scene.infront, W / H);
    }
    // Holi: many more petals than the tree has.
    if (mood?.petals && kind === 0 && !rain)
      this.bits(scene, common, 0, 40, 30, W / H);
    if (rain) {
      this.bits(scene, common, 6, 0, 90, W / H, 0.016);
      this.bits(scene, common, 5, 0, 130, W / H, 0.05);
    }
    if (mood?.lamps) this.bits(scene, common, 7, 0, 28, W / H, 0.016);
    if (mood?.diyas) this.bits(scene, common, 8, 0, mood.diyas, W / H, 0.026);

    if (this.old) {
      const share = (now - this.old.from) / this.old.ms;
      if (share >= 1) this.dropOld();
      else {
        const { fade } = this.programs;
        common(fade);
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
    common: (p: Program) => void,
    kind: number,
    first: number,
    count: number,
    aspect: number,
    size = scene.look.bits.size
  ) {
    if (!count) return;
    const { gl } = this;
    const p = this.programs.bits;
    const { bits } = scene.look;
    common(p);
    gl.uniform4f(p.at.uBits, kind, bits.fall, bits.drift, size);
    const own = kind < 5;
    const day = scene.look.flicker === 0;
    // Rain is as light as the sky it falls from.
    const rain: [number, number, number] = day
      ? [0.94, 0.96, 0.98]
      : [0.5, 0.57, 0.68];
    gl.uniform3f(p.at.uTint, ...(own ? bits.tint : rain));
    const three = kind === 0 ? this.mood?.petals : this.mood?.lamps;
    gl.uniform3fv(p.at["uLamp[0]"], three?.flat() ?? Array(9).fill(1));
    gl.uniform1f(p.at.uAspect, aspect);
    gl.uniform1f(p.at.uBehind, first || !own ? 0 : 1);
    if (scene.sprites) this.bind(p, "uSprites", 1, scene.sprites);
    this.bind(p, "uMap", 2, scene.map);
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
    gl.bindAttribLocation(program, 0, "aCorner");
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

  private buffer(data: Float32Array<ArrayBuffer>) {
    const { gl } = this;
    const b = gl.createBuffer()!;
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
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
    for (const t of [scene.picture, scene.map, scene.sprites])
      if (t) gl.deleteTexture(t);
    this.scene = null;
  }
}
