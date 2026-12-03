// Satellite nowcast: where the clouds and rain seen by Meteosat will be in the next few hours, by measuring how
// they moved over the last 30 minutes and sliding the latest picture forward ("advection"). This is how
// nowcasts work where there is no weather radar. It knows nothing about storms growing or dying, so its skill
// fades within a few hours; the Live sky tab checks it against the last hour every time it loads.
// Pure functions on plain arrays (no DOM), so they can be tested outside the browser.

/** Motion between two greyscale images a → b (same size), by block matching on a coarse grid.
 *  Returns { gw, gh, step, u, v } with displacement in pixels per (a → b) interval, NaN where unknown. */
export function motionField(a, b, W, H, { block = 16, step = 8, search = 6, minTexture = 6, minCloud = 90 } = {}) {
  const gw = Math.floor((W - block) / step) + 1, gh = Math.floor((H - block) / step) + 1;
  const u = new Float32Array(gw * gh).fill(NaN), v = new Float32Array(gw * gh).fill(NaN);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      const x0 = gx * step, y0 = gy * step;
      // skip clear-sky or flat blocks: no features to track
      let sum = 0, sum2 = 0, cloudy = 0;
      for (let y = y0; y < y0 + block; y++) for (let x = x0; x < x0 + block; x++) {
        const p = a[y * W + x]; sum += p; sum2 += p * p; if (p >= minCloud) cloudy++;
      }
      const n = block * block, sd = Math.sqrt(Math.max(0, sum2 / n - (sum / n) ** 2));
      if (sd < minTexture || cloudy < n * 0.1) continue;
      const S = 2 * search + 1, surf = new Float32Array(S * S).fill(Infinity);
      let best = Infinity, bu = 0, bv = 0;
      for (let dy = -search; dy <= search; dy++) {
        for (let dx = -search; dx <= search; dx++) {
          if (x0 + dx < 0 || y0 + dy < 0 || x0 + dx + block > W || y0 + dy + block > H) continue;
          let sad = 0;
          for (let y = 0; y < block; y++) {
            const ra = (y0 + y) * W + x0, rb = (y0 + dy + y) * W + x0 + dx;
            for (let x = 0; x < block; x++) sad += Math.abs(a[ra + x] - b[rb + x]);
          }
          surf[(dy + search) * S + dx + search] = sad;
          if (sad < best) { best = sad; bu = dx; bv = dy; }
        }
      }
      const zero = surf[search * S + search];
      // keep a move only if it clearly beats "no move" (otherwise noise picks random vectors)
      if (!(best < zero * 0.97 || (bu === 0 && bv === 0))) continue;
      // sub-pixel: fit a parabola through the best match and its neighbours on each axis
      const at = (dx, dy) => surf[(dy + search) * S + dx + search];
      const sub = (m, c, p) => (Number.isFinite(m) && Number.isFinite(p) && m + p - 2 * c > 0 ? Math.max(-0.5, Math.min(0.5, (m - p) / (2 * (m + p - 2 * c)))) : 0);
      const fu = Math.abs(bu) < search ? sub(at(bu - 1, bv), best, at(bu + 1, bv)) : 0;
      const fv = Math.abs(bv) < search ? sub(at(bu, bv - 1), best, at(bu, bv + 1)) : 0;
      u[gy * gw + gx] = bu + fu; v[gy * gw + gx] = bv + fv;
    }
  }
  return smooth({ gw, gh, step, block, u, v });
}

// Fill gaps and smooth: median of each 3×3 neighbourhood, then spread known vectors into empty cells
// (weather systems move together, so neighbours are a good guess), defaulting to the domain median.
function smooth(f) {
  const { gw, gh } = f, med = arr => { const s = arr.filter(Number.isFinite).sort((x, y) => x - y); return s.length ? s[s.length >> 1] : NaN; };
  const all = [med(Array.from(f.u)), med(Array.from(f.v))].map(x => (Number.isFinite(x) ? x : 0));
  const out = k => {
    const src = f[k], dst = new Float32Array(src.length);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const nb = [];
      for (let r = 2; r <= 6 && nb.filter(Number.isFinite).length < 3; r += 2) {
        nb.length = 0;
        for (let j = -r / 2; j <= r / 2; j++) for (let i = -r / 2; i <= r / 2; i++) {
          const xx = x + i, yy = y + j;
          if (xx >= 0 && yy >= 0 && xx < gw && yy < gh) nb.push(src[yy * gw + xx]);
        }
      }
      const m = med(nb);
      dst[y * gw + x] = Number.isFinite(m) ? m : all[k === "u" ? 0 : 1];
    }
    return dst;
  };
  return { ...f, u: blur(out("u"), gw, gh, 3), v: blur(out("v"), gw, gh, 3), median: all };
}

// Gaussian blur of a grid (sigma in grid cells). Weather systems move together over ~100 km, so a smooth
// field slides the cloud picture as a whole instead of tearing it into swirls.
function blur(g, gw, gh, sigma) {
  const r = Math.ceil(2.5 * sigma), w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-((i - r) ** 2) / (2 * sigma * sigma)));
  const pass = (src, horiz) => {
    const dst = new Float32Array(src.length);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      let s = 0, ws = 0;
      for (let k = -r; k <= r; k++) {
        const xx = horiz ? x + k : x, yy = horiz ? y : y + k;
        if (xx < 0 || yy < 0 || xx >= gw || yy >= gh) continue;
        s += src[yy * gw + xx] * w[k + r]; ws += w[k + r];
      }
      dst[y * gw + x] = s / ws;
    }
    return dst;
  };
  return pass(pass(g, true), false);
}

/** Half-size greyscale copy (2×2 average), for measuring motion on a coarser, less noisy picture. */
export function half(g, W, H) {
  const w = W >> 1, h = H >> 1, o = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = 2 * y * W + 2 * x;
    o[y * w + x] = (g[i] + g[i + 1] + g[i + W] + g[i + W + 1]) / 4;
  }
  return o;
}

/** A motion field measured on a picture `k` times smaller, expressed in full-size pixels. */
export function scaleField(f, k) {
  return { ...f, step: f.step * k, block: f.block * k, u: f.u.map(x => x * k), v: f.v.map(x => x * k), median: f.median.map(x => x * k) };
}

// Displacement at any pixel (bilinear between grid cells, cell centres at step*i + block/2).
function flowAt(f, x, y) {
  const gx = Math.min(f.gw - 1, Math.max(0, (x - f.block / 2) / f.step)), gy = Math.min(f.gh - 1, Math.max(0, (y - f.block / 2) / f.step));
  const x0 = Math.floor(gx), y0 = Math.floor(gy), x1 = Math.min(f.gw - 1, x0 + 1), y1 = Math.min(f.gh - 1, y0 + 1), fx = gx - x0, fy = gy - y0;
  const lerp = k => {
    const g = f[k], a = g[y0 * f.gw + x0], b = g[y0 * f.gw + x1], c = g[y1 * f.gw + x0], d = g[y1 * f.gw + x1];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
  };
  return [lerp("u"), lerp("v")];
}

/** Slide an RGBA image along the motion field by `factor` intervals (backward lookup, bilinear).
 *  Pixels that would come from outside the picture become transparent. */
export function advectRGBA(src, W, H, f, factor) {
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const [du, dv] = flowAt(f, x, y), sx = x - du * factor, sy = y - dv * factor;
    if (sx < 0 || sy < 0 || sx > W - 1 || sy > H - 1) continue;
    const x0 = Math.floor(sx), y0 = Math.floor(sy), x1 = Math.min(W - 1, x0 + 1), y1 = Math.min(H - 1, y0 + 1), fx = sx - x0, fy = sy - y0;
    const o = (y * W + x) * 4, p = (yy, xx) => (yy * W + xx) * 4;
    for (let c = 0; c < 4; c++) {
      out[o + c] = (src[p(y0, x0) + c] * (1 - fx) + src[p(y0, x1) + c] * fx) * (1 - fy) + (src[p(y1, x0) + c] * (1 - fx) + src[p(y1, x1) + c] * fx) * fy;
    }
  }
  return out;
}

export const greyOf = rgba => { const g = new Float32Array(rgba.length / 4); for (let i = 0; i < g.length; i++) g[i] = rgba[i * 4 + 3] ? rgba[i * 4] : 0; return g; };

/** How much closer the motion forecast got than "no change", on cloudy pixels: 1 − MAE(forecast)/MAE(no change). */
export function hindcastSkill(pred, persist, actual, minCloud = 90) {
  let ep = 0, en = 0, n = 0;
  for (let i = 0; i < actual.length; i++) {
    if (actual[i] < minCloud && persist[i] < minCloud && pred[i] < minCloud) continue;
    ep += Math.abs(pred[i] - actual[i]); en += Math.abs(persist[i] - actual[i]); n++;
  }
  return n > 50 && en > 0 ? { skill: 1 - ep / en, pixels: n } : null;
}
