'use client';

// New Year fireworks for /order: one transparent canvas BEHIND the page content (no
// pointer events). Rockets rise, burst into glowing particles with gravity and
// fading trails. Starts only once the menu has rendered (the 'jd-menu-ready'
// event from OrderForm, or 1.5s on pages without a menu) so the page never
// feels slow. Sleeps while the tab is hidden, off with reduce-motion, and a
// finale plays at midnight ('jd-new-year' from NewYearTimer).

import { useEffect, useRef } from 'react';

type Particle = { x: number; y: number; px: number; py: number; vx: number; vy: number; life: number; decay: number; color: string; size: number; glitter: boolean };
type Rocket = { x: number; y: number; px: number; py: number; vy: number; vx: number; ty: number; palette: string[] };

const PALETTES = [
  ['#F5C542', '#FFE9A8', '#FFFFFF'], // gold
  ['#FF4D5E', '#FFB3BA', '#FFFFFF'], // red
  ['#5AA9FF', '#B8DAFF', '#FFFFFF'], // blue
  ['#3DDC97', '#B5F5D8', '#FFFFFF'], // green
  ['#F5C542', '#FF4D5E'], // gold + red
  ['#FFFFFF', '#C9CED6'], // silver
];
const MAX_PARTICLES = 520;
type Flash = { x: number; y: number; life: number; color: string };

export default function Fireworks() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const rockets: Rocket[] = [];
    const parts: Particle[] = [];
    const flashes: Flash[] = [];
    let raf = 0;
    let launchTimer: ReturnType<typeof setTimeout> | null = null;
    let finaleUntil = 0;
    let started = false;
    let stopped = false;
    const scale = () => Math.min(1.25, Math.max(0.7, w / 420));

    const launch = () => {
      const palette = PALETTES[Math.floor(Math.random() * PALETTES.length)];
      const x = w * (0.15 + Math.random() * 0.7);
      rockets.push({
        x,
        y: h + 10,
        px: x,
        py: h + 10,
        vx: (Math.random() - 0.5) * 0.6,
        vy: -(h * 0.0125 + Math.random() * 2.2),
        ty: h * (0.1 + Math.random() * 0.3),
        palette,
      });
      loop();
    };

    const burst = (r: Rocket) => {
      flashes.push({ x: r.x, y: r.y, life: 1, color: r.palette[0] });
      const n = 64 + Math.floor(Math.random() * 30);
      const power = (2.8 + Math.random() * 1.8) * scale();
      const ring = Math.random() < 0.3; // some bursts are a clean ring
      for (let i = 0; i < n && parts.length < MAX_PARTICLES; i++) {
        const a = (Math.PI * 2 * i) / n + Math.random() * 0.08;
        const sp = ring ? power : power * (0.35 + Math.random() * 0.75);
        parts.push({
          x: r.x,
          y: r.y,
          px: r.x,
          py: r.y,
          vx: Math.cos(a) * sp,
          vy: Math.sin(a) * sp,
          life: 1,
          decay: 0.008 + Math.random() * 0.009,
          color: r.palette[i % r.palette.length],
          size: 2 + Math.random() * 1.4,
          glitter: Math.random() < 0.35,
        });
      }
    };

    const schedule = () => {
      if (stopped) return;
      const finale = Date.now() < finaleUntil;
      const wait = finale ? 220 + Math.random() * 260 : 1700 + Math.random() * 1900;
      launchTimer = setTimeout(() => {
        if (!document.hidden) launch();
        schedule();
      }, wait);
    };

    function loop() {
      if (raf || stopped) return;
      raf = requestAnimationFrame(frame);
    }

    function frame() {
      raf = 0;
      // Fade what's there (trails), then draw this frame additively for glow.
      ctx!.globalCompositeOperation = 'destination-out';
      ctx!.fillStyle = 'rgba(0,0,0,0.16)';
      ctx!.fillRect(0, 0, w, h);
      ctx!.globalCompositeOperation = 'lighter';

      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.px = r.x;
        r.py = r.y;
        r.x += r.vx;
        r.y += r.vy;
        r.vy *= 0.985;
        ctx!.strokeStyle = 'rgba(255,233,168,0.9)';
        ctx!.lineWidth = 1.6;
        ctx!.beginPath();
        ctx!.moveTo(r.px, r.py + 6);
        ctx!.lineTo(r.x, r.y);
        ctx!.stroke();
        if (r.y <= r.ty || r.vy > -1.2) {
          burst(r);
          rockets.splice(i, 1);
        }
      }

      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        const g = ctx!.createRadialGradient(f.x, f.y, 0, f.x, f.y, 46 * (1.4 - f.life));
        g.addColorStop(0, `rgba(255,255,255,${0.9 * f.life})`);
        g.addColorStop(0.35, f.color + Math.round(160 * f.life).toString(16).padStart(2, '0'));
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx!.fillStyle = g;
        ctx!.beginPath();
        ctx!.arc(f.x, f.y, 46, 0, Math.PI * 2);
        ctx!.fill();
        f.life -= 0.12;
        if (f.life <= 0) flashes.splice(i, 1);
      }

      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.px = p.x;
        p.py = p.y;
        p.vx *= 0.975;
        p.vy = p.vy * 0.975 + 0.045;
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;
        if (p.life <= 0) {
          parts.splice(i, 1);
          continue;
        }
        const alpha = p.glitter && Math.random() < 0.3 ? p.life * 0.25 : p.life;
        ctx!.globalAlpha = Math.max(0, alpha);
        ctx!.strokeStyle = p.color;
        ctx!.lineWidth = p.size;
        ctx!.lineCap = 'round';
        ctx!.beginPath();
        ctx!.moveTo(p.px - p.vx * 1.5, p.py - p.vy * 1.5);
        ctx!.lineTo(p.x, p.y);
        ctx!.stroke();
        // bright head
        ctx!.fillStyle = p.color;
        ctx!.beginPath();
        ctx!.arc(p.x, p.y, p.size * 0.75, 0, Math.PI * 2);
        ctx!.fill();
      }
      ctx!.globalAlpha = 1;

      // Keep drawing while anything is on screen; otherwise sleep until the next launch.
      if (rockets.length || parts.length || flashes.length) loop();
      else ctx!.clearRect(0, 0, w, h);
    }

    const start = () => {
      if (started) return;
      started = true;
      launch();
      schedule();
    };
    // Menu first: wait for OrderForm's signal (or a short delay on pages without a menu).
    const onReady = () => setTimeout(start, 400);
    window.addEventListener('jd-menu-ready', onReady);
    const fallback = setTimeout(start, document.querySelector('[data-order-menu]') ? 6000 : 1500);
    const onFinale = () => {
      finaleUntil = Date.now() + 12_000;
      if (launchTimer) clearTimeout(launchTimer);
      start();
      schedule();
    };
    window.addEventListener('jd-new-year', onFinale);
    window.addEventListener('resize', resize);

    return () => {
      stopped = true;
      cancelAnimationFrame(raf);
      if (launchTimer) clearTimeout(launchTimer);
      clearTimeout(fallback);
      window.removeEventListener('jd-menu-ready', onReady);
      window.removeEventListener('jd-new-year', onFinale);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={ref} className="fixed inset-0 z-0 w-full h-full pointer-events-none" aria-hidden="true" />;
}
