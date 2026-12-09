// Праздничные украшения: шарики в шапке, градиент для колец и салют из конфетти
(() => {
  const COLORS = ['#ffc83a', '#ff7aa8', '#12a096', '#5a96ff', '#ffffff', '#c3123f'];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  // Шарики в правой части шапки
  const top = document.querySelector('.top');
  if (top) {
    const b = document.createElement('div');
    b.className = 'balloons';
    b.setAttribute('aria-hidden', 'true');
    const balloon = (x, y, c, d) => `
      <g class="bl" style="animation-delay:${d}s">
        <path d="M${x} ${y + 46} q-6 18 4 34 q8 14 -2 30" fill="none" stroke="rgba(255,255,255,.7)" stroke-width="1.5"/>
        <ellipse cx="${x}" cy="${y}" rx="26" ry="32" fill="${c}"/>
        <ellipse cx="${x - 9}" cy="${y - 12}" rx="6" ry="10" fill="#fff" opacity=".35"/>
        <path d="M${x - 5} ${y + 31} h10 l-5 7z" fill="${c}"/>
      </g>`;
    b.innerHTML = `<svg viewBox="0 0 220 170">${balloon(40, 50, '#ffc83a', 0)}${balloon(105, 40, '#5a96ff', .8)}${balloon(170, 56, '#12a096', 1.6)}${balloon(138, 88, '#ff7aa8', 2.4)}</svg>`;
    top.appendChild(b);
  }

  // Общий радужный градиент для колец вокруг видеокружков
  const defs = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  defs.setAttribute('width', '0'); defs.setAttribute('height', '0'); defs.setAttribute('aria-hidden', 'true');
  defs.style.position = 'absolute';
  defs.innerHTML = '<defs><linearGradient id="party" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffc83a"/><stop offset=".35" stop-color="#ff7aa8"/><stop offset=".7" stop-color="#c3123f"/><stop offset="1" stop-color="#5a96ff"/></linearGradient></defs>';
  document.body.prepend(defs);

  // Салют из конфетти: window.confetti()
  window.confetti = () => {
    if (reduce) return;
    const cv = document.createElement('canvas');
    cv.className = 'confetti';
    const dpr = Math.min(2, devicePixelRatio || 1);
    const W = innerWidth, H = innerHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    document.body.appendChild(cv);
    const g = cv.getContext('2d'); g.scale(dpr, dpr);
    const parts = Array.from({ length: 160 }, (_, i) => ({
      x: i % 2 ? W * 0.15 : W * 0.85, y: H * 0.75,
      vx: (i % 2 ? 1 : -1) * (2 + Math.random() * 7), vy: -(9 + Math.random() * 9),
      s: 5 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - .5) * .3,
      c: COLORS[i % COLORS.length], round: Math.random() < .35
    }));
    const t0 = performance.now();
    (function frame(t) {
      g.clearRect(0, 0, W, H);
      const age = (t - t0) / 1000;
      for (const p of parts) {
        p.vy += 0.32; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
        g.save(); g.translate(p.x, p.y); g.rotate(p.r);
        g.globalAlpha = Math.max(0, 1 - Math.max(0, age - 2));
        g.fillStyle = p.c;
        if (p.round) { g.beginPath(); g.arc(0, 0, p.s / 2, 0, 7); g.fill(); }
        else g.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2);
        g.restore();
      }
      if (age < 3) requestAnimationFrame(frame); else cv.remove();
    })(t0);
  };
})();
