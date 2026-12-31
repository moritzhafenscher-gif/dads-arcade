// One gust function of place and time, the same in JavaScript and GLSL. Fronts travel at 11 m/s.
export const WIND_DIR = [0.834, 0.552], WIND_SPEED = 11; // direction in x, z
const ss = (a, b, v) => { const u = Math.min(1, Math.max(0, (v - a) / (b - a))); return u * u * (3 - 2 * u); };
/** Strength 0.12 to 1 at a place. time in seconds (keep it below 3600). */
export function gust(x, z, time) {
  const a = x * WIND_DIR[0] + z * WIND_DIR[1] - WIND_SPEED * time, c = -x * WIND_DIR[1] + z * WIND_DIR[0];
  const w = a * 0.036 + Math.sin(c * 0.021 + a * 0.004) * 1.3;
  const n = Math.sin(w) * 0.6 + Math.sin(w * 2.3 + 1.7 + c * 0.013) * 0.3 + Math.sin(w * 0.37 + 4.1) * 0.35;
  return 0.12 + 0.88 * ss(-0.2, 1.05, n);
}
export const WIND_GLSL = /* glsl */`
const vec2 WIND_DIR = vec2(0.834, 0.552);
float gust(vec2 p, float time) {
  float a = dot(p, WIND_DIR) - 11.0 * time, c = dot(p, vec2(-0.552, 0.834));
  float w = a * 0.036 + sin(c * 0.021 + a * 0.004) * 1.3;
  float n = sin(w) * 0.6 + sin(w * 2.3 + 1.7 + c * 0.013) * 0.3 + sin(w * 0.37 + 4.1) * 0.35;
  return 0.12 + 0.88 * smoothstep(-0.2, 1.05, n);
}`;
