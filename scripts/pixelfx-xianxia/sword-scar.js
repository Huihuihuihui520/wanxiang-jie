import { fit, cycle, sparkle, TAU, WHITE } from "../../core/index.js";

export const meta = {
  name: "Sword Scar Ground",
  desc: "Looping ground-etched X-cross sword scar glowing with flickering sword-qi embers.",
  tags: ["xianxia", "scar", "ground", "loop"],
  size: [64, 64],
  origin: [32, 32],
  duration: 0.9,
  loop: true,
  fps: 18,
  bg: "dark",
  options: {
    palette: ["#1e283c", "#425c82", "#789cc8", "#b4d2f0", "#e4f2ff", "#ffffff"],
    seed: 71,
  },
};

const D = meta.duration;

export function draw(p, t, o) {
  const C = fit(o.palette, 6), ph = t / D;
  const pulse = 0.78 + 0.22 * Math.sin(ph * TAU * 2);
  p.glow(0, 0, 28, C[2], 0.28 * pulse);
  for (const ang of [-0.42, 0.42, 0]) {
    const r = ang === 0 ? 25 : 22;
    const ax = -Math.cos(ang) * r, ay = -Math.sin(ang) * r;
    const bx = Math.cos(ang) * r, by = Math.sin(ang) * r;
    p.glowLine(ax, ay, bx, by, 5, C[3], 0.42 * pulse);
    p.line(ax, ay, bx, by, ang === 0 ? WHITE : C[4]);
  }
  sparkle(p, 0, 0, 3.2 * pulse, WHITE, C[4], 0.75 * pulse);
  cycle(t, D, 10, o.seed, (r) => r.range(0.35, 0.6), (age, life, r) => {
    const k = Math.sin((age / life) * Math.PI);
    p.dot(r.range(-20, 20), r.range(-10, 10), k > 0.6 ? WHITE : C[3], k);
  });
}
