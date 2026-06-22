/* ============================================================
   VZ 공통 엔진 (전역 VZ) — 제어·추정·모션플래닝 트랙 공용 헬퍼.
   코어 + linePlot + VZ.LA + VZ.SIM(시뮬) + VZ.EST(추정) + VZ.PLAN(경로계획).
   모든 수치는 페이지에서 실시간 계산. 외부 출처 인용 없음.
   ============================================================ */
(function (global) {
  'use strict';
  const fmt = (n, d = 2) => {
    if (!isFinite(n)) return n > 0 ? '∞' : '−∞';
    const r = Number(n).toFixed(d);
    return Object.is(parseFloat(r), -0) ? (0).toFixed(d) : r;
  };
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const PALETTE = ['#60a5fa', '#fbbf24', '#94a3b8', '#34d399', '#f472b6', '#c084fc', '#fb7185', '#37bdf8'];

  function setupStepper(stepperSel = '#stepper', panelSel = '[data-panel]') {
    const stepper = document.querySelector(stepperSel);
    if (!stepper) return;
    const panels = [...document.querySelectorAll(panelSel)];
    stepper.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const s = b.dataset.s;
      stepper.querySelectorAll('button').forEach(x => x.classList.toggle('active', x === b));
      panels.forEach(p => p.classList.toggle('show', p.dataset.panel === s));
      const top = stepper.getBoundingClientRect().top + window.scrollY - 10;
      window.scrollTo({ top, behavior: 'smooth' });
    });
  }
  function mountTopnav(sel, badge) {
    const el = document.querySelector(sel);
    if (!el) return;
    el.innerHTML = `<a class="home" href="index.html">← 목차로</a><span class="chapbadge">${badge}</span>`;
  }
  function barRow(label, frac, { win = false, color = null, pctText = null } = {}) {
    const c = color || (win ? 'var(--hot)' : 'var(--q)');
    return `<div class="barrow ${win ? 'win' : ''}">
      <div class="bw">${label}${win ? ' 🏆' : ''}</div>
      <div class="track"><div class="fill" style="width:${(clamp(frac, 0, 1) * 100).toFixed(1)}%;background:${c}"></div></div>
      <div class="pct">${pctText != null ? pctText : (frac * 100).toFixed(1) + '%'}</div>
    </div>`;
  }
  global.VZ = { fmt, clamp, PALETTE, setupStepper, mountTopnav, barRow };
})(window);

/* ============================================================ 꺾은선 차트 (VZ.linePlot) ============================================================ */
(function (global) {
  'use strict';
  const VZ = global.VZ;
  function linePlot(series, opts = {}) {
    const W = opts.W || 460, H = opts.H || 230, padL = 44, padR = 14, padT = opts.legend === false ? 14 : 30, padB = 34;
    const all = series.filter(s => s.pts && s.pts.length);
    let xmin = opts.xmin, xmax = opts.xmax, ymin = opts.ymin, ymax = opts.ymax;
    if (xmin == null) xmin = Math.min(...all.flatMap(s => s.pts.map(p => p[0])), 0);
    if (xmax == null) xmax = Math.max(...all.flatMap(s => s.pts.map(p => p[0])), 1);
    if (ymin == null) ymin = Math.min(...all.flatMap(s => s.pts.map(p => p[1])), 0);
    if (ymax == null) ymax = Math.max(...all.flatMap(s => s.pts.map(p => p[1])), 1);
    if (ymax === ymin) ymax = ymin + 1; if (xmax === xmin) xmax = xmin + 1;
    const px = x => padL + (x - xmin) / (xmax - xmin) * (W - padL - padR);
    const py = y => H - padB - (y - ymin) / (ymax - ymin) * (H - padT - padB);
    let g = '';
    for (let i = 0; i <= 4; i++) { const yv = ymin + (ymax - ymin) * i / 4, y = py(yv);
      g += `<line class="gridline" x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}"/>`;
      g += `<text class="axislabel" x="${padL - 6}" y="${y + 3}" text-anchor="end">${VZ.fmt(yv, Math.abs(ymax - ymin) >= 10 ? 0 : 1)}</text>`; }
    g += `<line class="axis" x1="${padL}" y1="${py(ymin)}" x2="${W - padR}" y2="${py(ymin)}"/>`;
    g += `<line class="axis" x1="${padL}" y1="${padT}" x2="${padL}" y2="${H - padB}"/>`;
    if (opts.xlab) g += `<text class="axislabel" x="${(padL + W - padR) / 2}" y="${H - padB + 16}" text-anchor="middle">${opts.xlab}</text>`;
    if (opts.hline != null) { const y = py(opts.hline); g += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="var(--good)" stroke-width="1.5" stroke-dasharray="4 3"/>`;
      if (opts.hlabel) g += `<text class="axislabel" x="${W - padR}" y="${y - 4}" text-anchor="end" fill="var(--good)">${opts.hlabel}</text>`; }
    all.forEach(s => {
      if (s.pts.length === 1) { // 단일 점은 path로 안 그려지므로 원으로
        g += `<circle cx="${px(s.pts[0][0]).toFixed(1)}" cy="${py(s.pts[0][1]).toFixed(1)}" r="${(s.width || 4)}" fill="${s.color}" ${s.opacity != null ? `opacity="${s.opacity}"` : ''}/>`; return;
      }
      const d = s.pts.map((p, i) => `${i ? 'L' : 'M'}${px(p[0]).toFixed(1)},${py(p[1]).toFixed(1)}`).join(' ');
      g += `<path d="${d}" fill="none" stroke="${s.color}" stroke-width="${s.width || 2.5}" ${s.opacity != null ? `opacity="${s.opacity}"` : ''} ${s.dash ? `stroke-dasharray="${s.dash}"` : ''} stroke-linejoin="round"/>`; });
    if (opts.legend !== false) { let lx = padL;
      all.forEach(s => { if (!s.label) return;
        g += `<line x1="${lx}" y1="10" x2="${lx + 16}" y2="10" stroke="${s.color}" stroke-width="3" ${s.dash ? `stroke-dasharray="${s.dash}"` : ''}/>`;
        g += `<text x="${lx + 20}" y="13" font-size="11" font-family="JetBrains Mono" fill="var(--muted)">${s.label}</text>`;
        lx += 26 + (s.label.length * 7.2); }); }
    return `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img" aria-label="${opts.aria || '꺾은선 차트'}" style="max-width:100%;display:block">${g}</svg>`;
  }
  VZ.linePlot = linePlot;
})(window);

/* ============================================================ 2D 화살표/애니메이션 (VZ.LA) ============================================================ */
(function (global) {
  'use strict';
  const VZ = global.VZ;
  let _ah = 0;
  function arrowPx(x1, y1, x2, y2, color, { lw = 2.5 } = {}) {
    const id = 'ah' + (_ah++);
    let s = `<defs><marker id="${id}" markerWidth="9" markerHeight="9" refX="7" refY="4.5" orient="auto"><path d="M0,0 L9,4.5 L0,9 Z" fill="${color}"/></marker></defs>`;
    s += `<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="${color}" stroke-width="${lw}" marker-end="url(#${id})"/>`;
    return s;
  }
  VZ.LA = { arrowPx };
})(window);

/* ============================================================
   제어 시뮬 엔진 (VZ.SIM) — 실시간 물리 루프 + PID + 플랜트
   loop: requestAnimationFrame 루프, onStep(dt) 호출(탭 비활성 dt 점프 방지).
   makePID: 상태 있는 PID, P/I/D 성분을 분리해 반환(시각화용).
   플랜트: firstOrder·secondOrder·pendulum(도립)·cartpole·droneHeight·attitude.
   ============================================================ */
(function (global) {
  'use strict';
  const VZ = global.VZ, clamp = VZ.clamp;

  function loop(onStep, opts = {}) {
    let raf = 0, running = false, last = 0, sp = opts.speed || 1;
    function frame(now) {
      if (!running) return;
      let dt = (now - last) / 1000; last = now;
      if (dt > 0.05) dt = 0.05;       // 탭 복귀 등 큰 점프 차단
      onStep(dt * sp); raf = requestAnimationFrame(frame);
    }
    return {
      start() { if (running) return; running = true; last = performance.now(); raf = requestAnimationFrame(frame); },
      stop() { running = false; cancelAnimationFrame(raf); },
      toggle() { running ? this.stop() : this.start(); },
      setSpeed(s) { sp = s; },
      get running() { return running; },
    };
  }

  // PID: g={kp,ki,kd, iMax, outMin, outMax, dMeas(측정값 미분=노이즈 완화)}
  function makePID(g) {
    let I = 0, prevE = null, prevMeas = null;
    return {
      reset() { I = 0; prevE = null; prevMeas = null; },
      get integ() { return I; },
      step(target, meas, dt) {
        const e = target - meas;
        I += e * dt; if (g.iMax != null) I = clamp(I, -g.iMax, g.iMax);
        let d = 0;
        if (g.dMeas) { if (prevMeas != null) d = -(meas - prevMeas) / dt; }
        else { if (prevE != null) d = (e - prevE) / dt; }
        prevE = e; prevMeas = meas;
        const P = g.kp * e, Iout = g.ki * I, D = g.kd * d;
        let u = P + Iout + D;
        let sat = false;
        if (g.outMin != null) { const c = clamp(u, g.outMin, g.outMax); if (c !== u) sat = true; u = c; }
        return { u, P, I: Iout, D, e, integ: I, sat };
      },
    };
  }

  // ---- 플랜트들 (각자 state, reset(), step(u, dt)) ----
  function subStep(dt, n, f) { const h = dt / n; for (let i = 0; i < n; i++) f(h); }

  // 1차계: x' = (K·u − x)/τ  (+외란 d). "값이 명령을 따라감" (크루즈·온도)
  function firstOrder({ tau = 1, K = 1, x0 = 0 } = {}) {
    const s = { x: x0 };
    return { s, reset() { s.x = x0; }, step(u, dt, d = 0) { subStep(dt, 4, h => { s.x += ((K * u - s.x) / tau + d) * h; }); return s.x; } };
  }
  // 2차계(질량-스프링-댐퍼): m x'' = u − c x' − k x (+외란). k=0이면 점질량+감쇠
  function secondOrder({ m = 1, c = 0.5, k = 0, x0 = 0, v0 = 0 } = {}) {
    const s = { x: x0, v: v0 };
    return { s, reset() { s.x = x0; s.v = v0; }, step(u, dt, d = 0) {
      subStep(dt, 4, h => { const a = (u - c * s.v - k * s.x) / m + d; s.v += a * h; s.x += s.v * h; }); return s.x; } };
  }
  // 도립진자: θ(위 기준)'' = (g/L)sinθ − b·θ' + u/(mL²). θ=0 불안정 평형. u=토크
  function pendulum({ g = 9.8, L = 1, m = 1, b = 0.2, th0 = 0.25 } = {}) {
    const s = { th: th0, w: 0 };
    return { s, reset() { s.th = th0; s.w = 0; }, step(u, dt, d = 0) {
      subStep(dt, 6, h => { const a = (g / L) * Math.sin(s.th) - b * s.w + u / (m * L * L) + d; s.w += a * h; s.th += s.w * h; }); return s.th; } };
  }
  // 카트폴: 카트 x, 막대 θ(위 기준). u=카트에 가하는 힘. (Barto 표준형)
  function cartpole({ mc = 1, mp = 0.2, L = 0.7, g = 9.8, x0 = 0, th0 = 0.18 } = {}) {
    const s = { x: x0, v: 0, th: th0, w: 0 };
    return { s, reset() { s.x = x0; s.v = 0; s.th = th0; s.w = 0; }, step(F, dt) {
      subStep(dt, 6, h => {
        const st = Math.sin(s.th), ct = Math.cos(s.th), tot = mc + mp;
        const temp = (F + mp * L * s.w * s.w * st) / tot;
        const thAcc = (g * st - ct * temp) / (L * (4 / 3 - mp * ct * ct / tot));
        const xAcc = temp - mp * L * thAcc * ct / tot;
        s.w += thAcc * h; s.th += s.w * h; s.v += xAcc * h; s.x += s.v * h;
      }); return s; } };
  }
  // 드론 1D 고도: y'' = u/m − g. u=추력. 호버 추력 = m·g
  function droneHeight({ m = 1, g = 9.8, y0 = 0 } = {}) {
    const s = { y: y0, v: 0 };
    return { s, reset() { s.y = y0; s.v = 0; }, step(u, dt, d = 0) {
      subStep(dt, 4, h => { const a = u / m - g + d; s.v += a * h; s.y += s.v * h; }); return s.y; }, hover: m * g };
  }
  // 자세(1축): θ'' = u/I − b·θ'. u=토크
  function attitude({ I = 0.3, b = 0.3, th0 = 0 } = {}) {
    const s = { th: th0, w: 0 };
    return { s, reset() { s.th = th0; s.w = 0; }, step(u, dt, d = 0) {
      subStep(dt, 4, h => { const a = u / I - b * s.w + d; s.w += a * h; s.th += s.w * h; }); return s.th; } };
  }

  // ---- 2D 사이드뷰 보드 + 그리기 ----
  function board(opts = {}) {
    const W = opts.W || 520, H = opts.H || 300, s = opts.s || 60;
    const ox = opts.ox == null ? W / 2 : opts.ox, oy = opts.oy == null ? H * 0.7 : opts.oy;
    return { W, H, s, X: x => ox + x * s, Y: y => oy - y * s, ox, oy };
  }
  function svg(b, inner, aria) { return `<svg width="${b.W}" height="${b.H}" viewBox="0 0 ${b.W} ${b.H}" role="img" aria-label="${aria || '제어 시뮬'}" style="max-width:100%;display:block">${inner}</svg>`; }
  function setLine(b, y, { color = 'var(--good)', label = null, horiz = true } = {}) {
    if (horiz) { let s = `<line x1="0" y1="${b.Y(y).toFixed(1)}" x2="${b.W}" y2="${b.Y(y).toFixed(1)}" stroke="${color}" stroke-width="1.5" stroke-dasharray="5 4"/>`;
      if (label) s += `<text x="6" y="${(b.Y(y) - 5).toFixed(1)}" fill="${color}" font-size="11" font-family="JetBrains Mono">${label}</text>`; return s; }
    let s = `<line x1="${b.X(y).toFixed(1)}" y1="0" x2="${b.X(y).toFixed(1)}" y2="${b.H}" stroke="${color}" stroke-width="1.5" stroke-dasharray="5 4"/>`;
    if (label) s += `<text x="${(b.X(y) + 5).toFixed(1)}" y="14" fill="${color}" font-size="11" font-family="JetBrains Mono">${label}</text>`; return s;
  }
  // 도립진자/막대: pivot(월드[x,y])에서 각 th(위 기준, 시계 반대 +)로 길이 L
  function pole(b, pivot, th, L, { color = 'var(--hot)', bob = true } = {}) {
    const tip = [pivot[0] + L * Math.sin(th), pivot[1] + L * Math.cos(th)];
    let s = `<line x1="${b.X(pivot[0]).toFixed(1)}" y1="${b.Y(pivot[1]).toFixed(1)}" x2="${b.X(tip[0]).toFixed(1)}" y2="${b.Y(tip[1]).toFixed(1)}" stroke="${color}" stroke-width="5" stroke-linecap="round"/>`;
    if (bob) s += `<circle cx="${b.X(tip[0]).toFixed(1)}" cy="${b.Y(tip[1]).toFixed(1)}" r="8" fill="${color}"/>`;
    s += `<circle cx="${b.X(pivot[0]).toFixed(1)}" cy="${b.Y(pivot[1]).toFixed(1)}" r="3.5" fill="var(--ink)"/>`;
    return s;
  }
  function cart(b, x, { w = 0.7, h = 0.32, color = 'var(--slate)' } = {}) {
    const px = b.X(x - w / 2), py = b.Y(0), pw = w * b.s, ph = h * b.s;
    let s = `<rect x="${px.toFixed(1)}" y="${(py - ph).toFixed(1)}" width="${pw.toFixed(1)}" height="${ph.toFixed(1)}" rx="5" fill="var(--panel-2)" stroke="${color}" stroke-width="1.5"/>`;
    s += `<circle cx="${b.X(x - w / 4).toFixed(1)}" cy="${py.toFixed(1)}" r="6" fill="none" stroke="${color}" stroke-width="2"/><circle cx="${b.X(x + w / 4).toFixed(1)}" cy="${py.toFixed(1)}" r="6" fill="none" stroke="${color}" stroke-width="2"/>`;
    return s;
  }
  function ground(b, y = 0) { return `<line x1="0" y1="${b.Y(y).toFixed(1)}" x2="${b.W}" y2="${b.Y(y).toFixed(1)}" stroke="rgba(255,255,255,.14)" stroke-width="1.5"/>`; }

  VZ.SIM = { loop, makePID, firstOrder, secondOrder, pendulum, cartpole, droneHeight, attitude, board, svg, setLine, pole, cart, ground };
})(window);

/* ============================================================ 상태추정 엔진 (VZ.EST) ============================================================ */
(function (global) {
  'use strict';
  const VZ = global.VZ;
  // ---- 1D 가우스 ----
  function pdf1(mu, v, x) { return Math.exp(-(x - mu) * (x - mu) / (2 * v)) / Math.sqrt(2 * Math.PI * v); }
  // 역분산 융합: 두 (평균,분산)을 합쳐 더 좁은 가우스 (칼만 보정·두 추정 섞기의 핵심)
  function fuse(ma, va, mb, vb) { const v = 1 / (1 / va + 1 / vb); return { mu: v * (ma / va + mb / vb), v }; }
  // 칼만 1D 예측: 이동(du)만큼 평균 이동 + 프로세스 노이즈(q)만큼 불확실성 증가
  function kPredict(mu, v, du, q) { return { mu: mu + du, v: v + q }; }
  // 칼만 1D 보정: 이노베이션(z-mu)을 이득 K만큼 반영. K=v/(v+r)
  function kUpdate(mu, v, z, r) { const K = v / (v + r); return { mu: mu + K * (z - mu), v: (1 - K) * v, K, innov: z - mu }; }
  // 가우스 곡선 점들 [x,pdf] (xs..xe)
  function bell(mu, v, xs, xe, n) { n = n || 80; const pts = []; for (let i = 0; i <= n; i++) { const x = xs + (xe - xs) * i / n; pts.push([x, pdf1(mu, v, x)]); } return pts; }
  // 신뢰도% : 기준분산 대비 좁을수록 100에 가까움
  function confidence(v, vRef) { return Math.max(0, Math.min(100, Math.round(100 * (1 - Math.sqrt(v) / Math.sqrt(vRef))))); }
  // 2x2 대칭 공분산 cov=[[a,b],[b,c]] → 타원 (k=시그마 배수)
  function ellipse(mx, my, a, b, c, k) {
    k = k == null ? 1 : k;
    const tr = (a + c) / 2, d = Math.sqrt(((a - c) / 2) * ((a - c) / 2) + b * b);
    const l1 = Math.max(1e-9, tr + d), l2 = Math.max(1e-9, tr - d);
    const ang = 0.5 * Math.atan2(2 * b, a - c);
    return { cx: mx, cy: my, rx: k * Math.sqrt(l1), ry: k * Math.sqrt(l2), ang, angDeg: ang * 180 / Math.PI };
  }
  // 보드 좌표에 공분산 타원 그리기 (board의 Y가 뒤집히므로 화면 회전각 = -angDeg)
  function ellipseSVG(bd, mx, my, a, b, c, { k = 1, color = 'var(--q)', fill = 'none', lw = 2 } = {}) {
    const e = ellipse(mx, my, a, b, c, k); const cx = bd.X(mx), cy = bd.Y(my), rx = e.rx * bd.s, ry = e.ry * bd.s;
    return `<ellipse cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${(-e.angDeg).toFixed(2)} ${cx.toFixed(1)} ${cy.toFixed(1)})" fill="${fill}" stroke="${color}" stroke-width="${lw}"/>`;
  }
  // 점 구름 그리기 (parts: [{x,y,w}], r 반지름은 가중치 비례 옵션)
  function dots(bd, parts, { color = 'var(--hot)', r = 2.5, wScale = false } = {}) {
    let s = ''; let wmax = 1e-9; if (wScale) for (const p of parts) if (p.w > wmax) wmax = p.w;
    for (const p of parts) { const rr = wScale ? (1 + 3 * (p.w / wmax)) : r; s += `<circle cx="${bd.X(p.x).toFixed(1)}" cy="${bd.Y(p.y).toFixed(1)}" r="${rr.toFixed(1)}" fill="${color}" opacity="${wScale ? (0.3 + 0.6 * (p.w / wmax)).toFixed(2) : 0.8}"/>`; }
    return s;
  }
  // 파티클 가중치 정규화
  function normalize(parts) { let s = 0; for (const p of parts) s += p.w; if (s <= 0) { for (const p of parts) p.w = 1 / parts.length; return; } for (const p of parts) p.w /= s; }
  // 유효 표본수(다양성) — 작으면 재샘플 필요
  function nEff(parts) { let s = 0; for (const p of parts) s += p.w * p.w; return s > 0 ? 1 / s : parts.length; }
  // 저분산(systematic) 재샘플링 — rnd: 0..1 난수 (가중 높은 입자가 복제됨)
  function resample(parts, rnd) {
    const n = parts.length; let sum = 0; for (const p of parts) sum += p.w; const step = sum / n;
    let r = step * (rnd == null ? 0.5 : rnd), c = parts[0].w, i = 0; const out = [];
    for (let m = 0; m < n; m++) { const U = r + m * step; while (U > c && i < n - 1) { i++; c += parts[i].w; } out.push({ x: parts[i].x, y: parts[i].y, th: parts[i].th, w: 1 / n }); }
    return out;
  }
  VZ.EST = { pdf1, fuse, kPredict, kUpdate, bell, confidence, ellipse, ellipseSVG, dots, normalize, nEff, resample };
})(window);

/* ============================================================ 모션 플래닝 엔진 (VZ.PLAN) ============================================================ */
(function (global) {
  'use strict';
  const VZ = global.VZ;
  const key = (x, y) => x + ',' + y;
  // 격자 g={cols,rows,walls:Set("x,y"),cost:Map("x,y"->c)|null,diag:bool}
  function makeGrid(cols, rows, diag) { return { cols, rows, walls: new Set(), cost: new Map(), diag: !!diag }; }
  function blocked(g, x, y) { return x < 0 || y < 0 || x >= g.cols || y >= g.rows || g.walls.has(key(x, y)); }
  function cellCost(g, x, y) { const c = g.cost.get(key(x, y)); return c == null ? 1 : c; }
  function neighbors(g, x, y) {
    const out = []; const d4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    const dirs = g.diag ? d4.concat([[1, 1], [1, -1], [-1, 1], [-1, -1]]) : d4;
    for (const [dx, dy] of dirs) { const nx = x + dx, ny = y + dy; if (blocked(g, nx, ny)) continue;
      if (dx && dy && (blocked(g, x + dx, y) || blocked(g, x, y + dy))) continue; // 코너 컷 방지
      out.push([nx, ny, dx && dy ? Math.SQRT2 : 1]); } return out;
  }
  // 통합 격자 탐색: mode 'bfs'|'dijkstra'|'astar'|'greedy', w=weighted A* 가중치
  function search(g, s, t, opts = {}) {
    const mode = opts.mode || 'astar', w = opts.w == null ? 1 : opts.w;
    const hf = (x, y) => g.diag ? Math.hypot(x - t[0], y - t[1]) : Math.abs(x - t[0]) + Math.abs(y - t[1]);
    const gScore = new Map([[key(s[0], s[1]), 0]]); const came = new Map(); const order = [];
    const open = [{ x: s[0], y: s[1] }]; const inClosed = new Set(); let found = false, seq = 0; const fifo = (mode === 'bfs');
    while (open.length) {
      let idx = 0;
      if (fifo) idx = 0; else { // min priority
        let best = Infinity; for (let i = 0; i < open.length; i++) { const o = open[i]; const gc = gScore.get(key(o.x, o.y));
          const p = mode === 'dijkstra' ? gc : mode === 'greedy' ? hf(o.x, o.y) : gc + w * hf(o.x, o.y);
          if (p < best) { best = p; idx = i; } } }
      const cur = open.splice(idx, 1)[0]; const ck = key(cur.x, cur.y);
      if (inClosed.has(ck)) continue; inClosed.add(ck); order.push([cur.x, cur.y]);
      if (cur.x === t[0] && cur.y === t[1]) { found = true; break; }
      for (const [nx, ny, step] of neighbors(g, cur.x, cur.y)) { const nk = key(nx, ny); if (inClosed.has(nk)) continue;
        const ng = gScore.get(ck) + step * cellCost(g, nx, ny);
        if (!gScore.has(nk) || ng < gScore.get(nk)) { gScore.set(nk, ng); came.set(nk, ck); open.push({ x: nx, y: ny }); } }
    }
    // 경로 복원
    let path = []; if (found) { let c = key(t[0], t[1]); while (c) { const [px, py] = c.split(',').map(Number); path.unshift([px, py]); c = came.get(c); } }
    return { path, order, found, cost: found ? gScore.get(key(t[0], t[1])) : Infinity, explored: order.length };
  }
  // C-space 팽창: 벽 둘레 radius(셀) 안을 막음 → 새 walls Set 반환(원본 보존)
  function inflate(g, radius) { const w = new Set(g.walls); const r = Math.ceil(radius);
    for (const cell of g.walls) { const [x, y] = cell.split(',').map(Number);
      for (let dx = -r; dx <= r; dx++) for (let dy = -r; dy <= r; dy++) if (Math.hypot(dx, dy) <= radius) {
        const nx = x + dx, ny = y + dy; if (nx >= 0 && ny >= 0 && nx < g.cols && ny < g.rows) w.add(key(nx, ny)); } }
    return w; }
  // 선분-장애물(원) 충돌: obs=[{x,y,r}]. true=충돌
  function segHit(p1, p2, obs) { for (const o of obs) { if (distSeg(o.x, o.y, p1, p2) <= o.r) return true; } return false; }
  function ptHit(p, obs) { for (const o of obs) if (Math.hypot(p[0] - o.x, p[1] - o.y) <= o.r) return true; return false; }
  function distSeg(px, py, a, b) { const vx = b[0] - a[0], vy = b[1] - a[1]; const wx = px - a[0], wy = py - a[1];
    const L2 = vx * vx + vy * vy; let tt = L2 ? (wx * vx + wy * vy) / L2 : 0; tt = Math.max(0, Math.min(1, tt));
    return Math.hypot(px - (a[0] + tt * vx), py - (a[1] + tt * vy)); }
  // 포텐셜 필드: 끌림(목표)+밀어냄(장애물) 합력 (연속 좌표)
  function potential(p, goal, obs, { ka = 1, kr = 80, rng = 2.5 } = {}) {
    let fx = ka * (goal[0] - p[0]), fy = ka * (goal[1] - p[1]); // 끌림(선형)
    for (const o of obs) { const dx = p[0] - o.x, dy = p[1] - o.y; const d = Math.hypot(dx, dy) - o.r; if (d < rng && d > 1e-3) {
      const m = kr * (1 / d - 1 / rng) / (d * d); fx += m * dx / (d + o.r); fy += m * dy / (d + o.r); } }
    return [fx, fy]; }
  // 샘플링 헬퍼 (연속)
  function nearest(nodes, p) { let bi = 0, bd = Infinity; for (let i = 0; i < nodes.length; i++) { const d = Math.hypot(nodes[i].x - p[0], nodes[i].y - p[1]); if (d < bd) { bd = d; bi = i; } } return bi; }
  function steer(from, to, step) { const dx = to[0] - from[0], dy = to[1] - from[1]; const d = Math.hypot(dx, dy); if (d <= step) return [to[0], to[1]]; return [from[0] + dx / d * step, from[1] + dy / d * step]; }
  // shortcut 다듬기: 충돌 없는 두 점은 직선으로 (path: [[x,y]...] 연속좌표, isFree(a,b))
  function shortcut(path, isFree, iters) { let p = path.slice(); iters = iters || 60;
    for (let k = 0; k < iters && p.length > 2; k++) { const i = 1 + Math.floor((p.length - 2) * ((k * 0.6180339887) % 1)); // 결정적 분포
      if (i <= 0 || i >= p.length - 1) continue; if (isFree(p[i - 1], p[i + 1])) p.splice(i, 1); } return p; }
  function pathLen(p) { let L = 0; for (let i = 1; i < p.length; i++) L += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return L; }
  // 비용/높이 → 색 (낮음 파랑 → 높음 빨강)
  function heatColor(t) { t = Math.max(0, Math.min(1, t)); const r = Math.round(40 + 215 * t), g = Math.round(90 + 60 * (1 - Math.abs(t - 0.5) * 2)), b = Math.round(230 * (1 - t)); return `rgb(${r},${g},${b})`; }
  VZ.PLAN = { makeGrid, blocked, cellCost, neighbors, search, inflate, segHit, ptHit, distSeg, potential, nearest, steer, shortcut, pathLen, heatColor, key };
  // ===== VZ.CV — 컴퓨터비전 엔진 (작은 그레이스케일 이미지/합성도형, 브라우저 실시간) =====
  // 이미지 g = {w,h,d:Float64Array(w*h)} 값 0..1
  function makeImg(w, h, fn) { const d = new Float64Array(w * h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d[y * w + x] = fn ? fn(x, y) : 0; return { w, h, d }; }
  function imAt(g, x, y) { x = x < 0 ? 0 : x >= g.w ? g.w - 1 : x; y = y < 0 ? 0 : y >= g.h ? g.h - 1 : y; return g.d[y * g.w + x]; } // edge replicate
  function imClone(g) { return { w: g.w, h: g.h, d: g.d.slice() }; }
  // 합성 이미지
  function imDisk(w, h, cx, cy, r, hi, lo) { hi = hi == null ? 1 : hi; lo = lo == null ? 0 : lo; return makeImg(w, h, (x, y) => Math.hypot(x - cx, y - cy) <= r ? hi : lo); }
  function imChecker(w, h, cell) { return makeImg(w, h, (x, y) => ((Math.floor(x / cell) + Math.floor(y / cell)) % 2) ? 0.85 : 0.15); }
  function imRamp(w, h, horiz) { return makeImg(w, h, (x, y) => (horiz ? x / (w - 1) : y / (h - 1))); }
  function imRect(w, h, x0, y0, rw, rh, hi, lo) { hi = hi == null ? 1 : hi; lo = lo == null ? 0 : lo; return makeImg(w, h, (x, y) => (x >= x0 && x < x0 + rw && y >= y0 && y < y0 + rh) ? hi : lo); }
  // 커널 (3x3) — flat 9개
  const KERNELS = {
    identity: [0, 0, 0, 0, 1, 0, 0, 0, 0],
    box: [1, 1, 1, 1, 1, 1, 1, 1, 1].map(v => v / 9),
    gaussian: [1, 2, 1, 2, 4, 2, 1, 2, 1].map(v => v / 16),
    sharpen: [0, -1, 0, -1, 5, -1, 0, -1, 0],
    sobelX: [-1, 0, 1, -2, 0, 2, -1, 0, 1],
    sobelY: [-1, -2, -1, 0, 0, 0, 1, 2, 1],
    emboss: [-2, -1, 0, -1, 1, 1, 0, 1, 2],
    outline: [-1, -1, -1, -1, 8, -1, -1, -1, -1],
  };
  // 컨볼루션(상관, 커널 뒤집지 않음 — 대칭 커널엔 동일, 직관 우선). edge replicate.
  function convolve(g, ker, kw) { kw = kw || 3; const kh = ker.length / kw; const ax = (kw - 1) >> 1, ay = (kh - 1) >> 1;
    const out = makeImg(g.w, g.h); for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) {
      let s = 0; for (let j = 0; j < kh; j++) for (let i = 0; i < kw; i++) s += ker[j * kw + i] * imAt(g, x + i - ax, y + j - ay);
      out.d[y * g.w + x] = s; } return out; }
  // 그래디언트 (sobel) → gx,gy,mag,ang(rad)
  function gradient(g) { const gx = convolve(g, KERNELS.sobelX), gy = convolve(g, KERNELS.sobelY);
    const mag = makeImg(g.w, g.h), ang = makeImg(g.w, g.h);
    for (let i = 0; i < g.d.length; i++) { mag.d[i] = Math.hypot(gx.d[i], gy.d[i]); ang.d[i] = Math.atan2(gy.d[i], gx.d[i]); }
    return { gx, gy, mag, ang }; }
  // Harris 코너 응답 R = det(M) - k*tr(M)^2, M = 윈도우 내 [[Ix² IxIy],[IxIy Iy²]]
  function harris(g, k, win) { k = k == null ? 0.05 : k; win = win || 1; const gx = convolve(g, KERNELS.sobelX), gy = convolve(g, KERNELS.sobelY);
    const Ixx = makeImg(g.w, g.h), Iyy = makeImg(g.w, g.h), Ixy = makeImg(g.w, g.h);
    for (let i = 0; i < g.d.length; i++) { Ixx.d[i] = gx.d[i] * gx.d[i]; Iyy.d[i] = gy.d[i] * gy.d[i]; Ixy.d[i] = gx.d[i] * gy.d[i]; }
    const R = makeImg(g.w, g.h);
    for (let y = 0; y < g.h; y++) for (let x = 0; x < g.w; x++) { let a = 0, b = 0, c = 0;
      for (let j = -win; j <= win; j++) for (let i = -win; i <= win; i++) { a += imAt(Ixx, x + i, y + j); b += imAt(Ixy, x + i, y + j); c += imAt(Iyy, x + i, y + j); }
      R.d[y * g.w + x] = (a * c - b * b) - k * (a + c) * (a + c); } return R; }
  // 구조텐서 한 지점(윈도우) → 2x2 합 [a b; b c]
  function structTensor(g, x, y, win) { win = win || 2; const gx = convolve(g, KERNELS.sobelX), gy = convolve(g, KERNELS.sobelY);
    let a = 0, b = 0, c = 0; for (let j = -win; j <= win; j++) for (let i = -win; i <= win; i++) { const ix = imAt(gx, x + i, y + j), iy = imAt(gy, x + i, y + j); a += ix * ix; b += ix * iy; c += iy * iy; } return [a, b, c]; }
  // 2x2 대칭 고유값
  function eig2(a, b, c) { const tr = a + c, det = a * c - b * b; const disc = Math.sqrt(Math.max(0, tr * tr / 4 - det)); return [tr / 2 + disc, tr / 2 - disc]; }
  // 허프(직선): 점들[[x,y]] → accumulator. theta 0..π, rho = x cosθ + y sinθ
  function hough(points, nTheta, rhoMax, nRho) { nTheta = nTheta || 90; nRho = nRho || 0; const acc = []; const thetas = [];
    for (let t = 0; t < nTheta; t++) thetas.push(t * Math.PI / nTheta);
    const rhoBins = nRho || (2 * Math.ceil(rhoMax) + 1); const acc2 = new Array(nTheta * rhoBins).fill(0);
    for (const [x, y] of points) for (let t = 0; t < nTheta; t++) { const rho = x * Math.cos(thetas[t]) + y * Math.sin(thetas[t]); const rb = Math.round(rho + rhoMax); if (rb >= 0 && rb < rhoBins) acc2[t * rhoBins + rb]++; }
    return { acc: acc2, nTheta, rhoBins, rhoMax, thetas }; }
  function houghPeak(H) { let bi = 0, bv = -1; for (let i = 0; i < H.acc.length; i++) if (H.acc[i] > bv) { bv = H.acc[i]; bi = i; } const t = Math.floor(bi / H.rhoBins), rb = bi % H.rhoBins; return { theta: H.thetas[t], rho: rb - H.rhoMax, votes: bv }; }
  // 점→직선 거리 (ax+by=c 정규형, theta/rho)
  function lineDist(pt, theta, rho) { return Math.abs(pt[0] * Math.cos(theta) + pt[1] * Math.sin(theta) - rho); }
  // RANSAC 직선: 2점 샘플 → 인라이어 카운트. rng()→[0,1)
  function ransacLine(pts, iters, thresh, rng) { iters = iters || 60; thresh = thresh || 1; let best = null;
    for (let it = 0; it < iters; it++) { const i = Math.floor(rng() * pts.length); let j = Math.floor(rng() * pts.length); if (j === i) j = (j + 1) % pts.length;
      const p = pts[i], q = pts[j]; const dx = q[0] - p[0], dy = q[1] - p[1]; const L = Math.hypot(dx, dy); if (L < 1e-9) continue;
      const theta = Math.atan2(dy, dx) + Math.PI / 2; const rho = p[0] * Math.cos(theta) + p[1] * Math.sin(theta);
      let inl = []; for (let m = 0; m < pts.length; m++) if (lineDist(pts[m], theta, rho) <= thresh) inl.push(m);
      if (!best || inl.length > best.inliers.length) best = { theta, rho, inliers: inl, i, j }; }
    return best; }
  // 최소제곱 직선(전체) → theta,rho (비교용, 이상치에 취약)
  function lsLine(pts) { let mx = 0, my = 0; for (const p of pts) { mx += p[0]; my += p[1]; } mx /= pts.length; my /= pts.length;
    let sxx = 0, sxy = 0, syy = 0; for (const p of pts) { const dx = p[0] - mx, dy = p[1] - my; sxx += dx * dx; sxy += dx * dy; syy += dy * dy; }
    const theta0 = 0.5 * Math.atan2(2 * sxy, sxx - syy); const theta = theta0 + Math.PI / 2; const rho = mx * Math.cos(theta) + my * Math.sin(theta); return { theta, rho }; }
  // 8x8 선형계 가우스 소거
  function solve8(A, b) { const n = b.length; const M = A.map((r, i) => r.concat([b[i]]));
    for (let c = 0; c < n; c++) { let piv = c; for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r; [M[c], M[piv]] = [M[piv], M[c]];
      const d = M[c][c]; if (Math.abs(d) < 1e-12) continue; for (let k = c; k <= n; k++) M[c][k] /= d;
      for (let r = 0; r < n; r++) if (r !== c) { const f = M[r][c]; for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k]; } }
    return M.map(r => r[n]); }
  // 호모그래피 DLT (4쌍, h9=1) src[i]=[x,y] → dst[i]=[u,v]. 반환 3x3 flat(9)
  function homography(src, dst) { const A = [], b = [];
    for (let i = 0; i < 4; i++) { const [x, y] = src[i], [u, v] = dst[i];
      A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]); b.push(u);
      A.push([0, 0, 0, x, y, 1, -v * x, -v * y]); b.push(v); }
    const h = solve8(A, b); return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1]; }
  function applyH(H, p) { const x = p[0], y = p[1]; const w = H[6] * x + H[7] * y + H[8]; return [(H[0] * x + H[1] * y + H[2]) / w, (H[3] * x + H[4] * y + H[5]) / w]; }
  // 핀홀 투영: 3D점[X,Y,Z](카메라좌표) → 이미지[u,v], 초점거리 f, 주점(cx,cy)
  function project(P, f, cx, cy) { cx = cx || 0; cy = cy || 0; return [f * P[0] / P[2] + cx, f * P[1] / P[2] + cy]; }
  // 스테레오 깊이: Z = f*baseline/disparity
  function stereoDepth(f, baseline, disparity) { return disparity <= 0 ? Infinity : f * baseline / disparity; }
  // 블록매칭 1행 시차: leftRow,rightRow (Float 배열), x위치, win, maxDisp → {disp, costs[]}
  function blockMatchSAD(left, right, x, win, maxDisp) { const costs = []; let bd = 0, bc = Infinity;
    for (let d = 0; d <= maxDisp; d++) { let s = 0, n = 0; for (let i = -win; i <= win; i++) { const xl = x + i, xr = x - d + i; if (xl < 0 || xl >= left.length || xr < 0 || xr >= right.length) { s += 1; n++; continue; } s += Math.abs(left[xl] - right[xr]); n++; } const c = s / n; costs.push(c); if (c < bc) { bc = c; bd = d; } }
    return { disp: bd, costs }; }
  // Lucas-Kanade 단일점(2x2): 두 이미지 g1,g2, 점(x,y), 윈도우 → [u,v] 흐름
  function lkFlow(g1, g2, x, y, win) { win = win || 2; const gx = convolve(g1, KERNELS.sobelX), gy = convolve(g1, KERNELS.sobelY);
    let a = 0, b = 0, c = 0, d = 0, e = 0; for (let j = -win; j <= win; j++) for (let i = -win; i <= win; i++) { const ix = imAt(gx, x + i, y + j), iy = imAt(gy, x + i, y + j); const it = imAt(g2, x + i, y + j) - imAt(g1, x + i, y + j); a += ix * ix; b += ix * iy; c += iy * iy; d += ix * it; e += iy * it; }
    const det = a * c - b * b; if (Math.abs(det) < 1e-9) return [0, 0]; return [-(c * d - b * e) / det, -(a * e - b * d) / det]; }
  // 이중선형 샘플(부동좌표)
  function imSample(g, fx, fy) { const x0 = Math.floor(fx), y0 = Math.floor(fy); const ax = fx - x0, ay = fy - y0;
    const a = imAt(g, x0, y0), b = imAt(g, x0 + 1, y0), c = imAt(g, x0, y0 + 1), d = imAt(g, x0 + 1, y0 + 1);
    return a * (1 - ax) * (1 - ay) + b * ax * (1 - ay) + c * (1 - ax) * ay + d * ax * ay; }
  // 반복 LK(워핑) — 큰 이동도 수렴. 반환 [u,v]
  function lkIter(g1, g2, x, y, win, iters) { win = win || 3; iters = iters || 8; const gx = convolve(g1, KERNELS.sobelX), gy = convolve(g1, KERNELS.sobelY);
    let u = 0, v = 0; for (let t = 0; t < iters; t++) { let a = 0, b = 0, c = 0, d = 0, e = 0;
      for (let j = -win; j <= win; j++) for (let i = -win; i <= win; i++) { const ix = imAt(gx, x + i, y + j), iy = imAt(gy, x + i, y + j); const it = imSample(g2, x + i + u, y + j + v) - imAt(g1, x + i, y + j); a += ix * ix; b += ix * iy; c += iy * iy; d += ix * it; e += iy * it; }
      const det = a * c - b * b; if (Math.abs(det) < 1e-9) break; u += -(c * d - b * e) / det; v += -(a * e - b * d) / det; } return [u, v]; }
  function grayCSS(v) { const c = Math.max(0, Math.min(255, Math.round(v * 255))); return `rgb(${c},${c},${c})`; }
  VZ.CV = { makeImg, imAt, imClone, imDisk, imChecker, imRamp, imRect, KERNELS, convolve, gradient, harris, structTensor, eig2, hough, houghPeak, lineDist, ransacLine, lsLine, solve8, homography, applyH, project, stereoDepth, blockMatchSAD, lkFlow, imSample, lkIter, grayCSS };

  // ===== VZ.OC — 최적제어·MPC 엔진 (작은 선형/비선형 시스템, 순수 JS 실시간) =====
  // 행렬: 중첩배열 [[..],[..]]. 벡터: [..]
  function eye(n){ const M=[]; for(let i=0;i<n;i++){ M.push(new Array(n).fill(0)); M[i][i]=1; } return M; }
  function mT(A){ const r=A.length,c=A[0].length,B=[]; for(let j=0;j<c;j++){ B.push([]); for(let i=0;i<r;i++)B[j].push(A[i][j]); } return B; }
  function mMul(A,B){ const r=A.length,k=B.length,c=B[0].length,C=[]; for(let i=0;i<r;i++){ C.push(new Array(c).fill(0)); for(let p=0;p<k;p++){ const a=A[i][p]; for(let j=0;j<c;j++)C[i][j]+=a*B[p][j]; } } return C; }
  function mvMul(A,x){ const r=A.length,c=x.length,y=new Array(r).fill(0); for(let i=0;i<r;i++){ let s=0; for(let j=0;j<c;j++)s+=A[i][j]*x[j]; y[i]=s; } return y; }
  function mAdd(A,B){ return A.map((r,i)=>r.map((v,j)=>v+B[i][j])); }
  function mSub(A,B){ return A.map((r,i)=>r.map((v,j)=>v-B[i][j])); }
  function mScale(A,s){ return A.map(r=>r.map(v=>v*s)); }
  function vAdd(a,b){ return a.map((v,i)=>v+b[i]); }
  function vSub(a,b){ return a.map((v,i)=>v-b[i]); }
  function vScale(a,s){ return a.map(v=>v*s); }
  function vDot(a,b){ let s=0; for(let i=0;i<a.length;i++)s+=a[i]*b[i]; return s; }
  // 일반 역행렬 (가우스-조던)
  function mInv(A){ const n=A.length; const M=A.map((r,i)=>r.concat(eye(n)[i]));
    for(let c=0;c<n;c++){ let piv=c; for(let r=c+1;r<n;r++)if(Math.abs(M[r][c])>Math.abs(M[piv][c]))piv=r; [M[c],M[piv]]=[M[piv],M[c]];
      const d=M[c][c]; if(Math.abs(d)<1e-12)continue; for(let k=0;k<2*n;k++)M[c][k]/=d;
      for(let r=0;r<n;r++)if(r!==c){ const f=M[r][c]; for(let k=0;k<2*n;k++)M[r][k]-=f*M[c][k]; } }
    return M.map(r=>r.slice(n)); }
  // 비용 J = Σ xᵀQx + uᵀRu  (x: 상태배열들, u: 입력배열들)
  function quadCost(xs, us, Q, R, xref){ let J=0; for(let t=0;t<xs.length;t++){ const e=xref?vSub(xs[t],xref):xs[t]; J+=vDot(e,mvMul(Q,e)); if(t<us.length)J+=vDot(us[t],mvMul(R,us[t])); } return J; }

  // RK4 적분 (연속 dynamics f(x,u)->xdot)
  function rk4(f,x,u,dt){ const k1=f(x,u); const k2=f(vAdd(x,vScale(k1,dt/2)),u); const k3=f(vAdd(x,vScale(k2,dt/2)),u); const k4=f(vAdd(x,vScale(k3,dt)),u);
    return x.map((xi,i)=>xi + dt/6*(k1[i]+2*k2[i]+2*k3[i]+k4[i])); }

  // 플랜트 정의들. 선형은 연속 (Ac,Bc) + dynamics f. dt로 이산화 가능.
  const PLANTS = {
    // 이중적분기: x=[위치,속도], u=가속도
    doubleInt: { n:2, m:1, f:(x,u)=>[x[1], u[0]], Ac:[[0,1],[0,0]], Bc:[[0],[1]] },
    // 스프링-댐퍼: x=[위치,속도], u=힘. k,c
    spring: (k=1,c=0.4)=>({ n:2, m:1, f:(x,u)=>[x[1], -k*x[0]-c*x[1]+u[0]], Ac:[[0,1],[-k,-c]], Bc:[[0],[1]] }),
    // 1D 로켓: x=[고도,속도], u=추력(가속도), 중력 g
    rocket: (g=1)=>({ n:2, m:1, g, f:(x,u)=>[x[1], u[0]-g], Ac:[[0,1],[0,0]], Bc:[[0],[1]] }),
    // 카트폴(비선형): x=[카트위치, 카트속도, 각도θ(위=0 or π), 각속도], u=수평힘
    cartpole: (mc=1,mp=0.2,l=0.5,g=9.8)=>({ n:4, m:1, mc,mp,l,g,
      f:(x,u)=>{ const [p,pd,th,thd]=x; const s=Math.sin(th),co=Math.cos(th); const F=u[0];
        const tot=mc+mp; const temp=(F+mp*l*thd*thd*s)/tot;
        const thdd=(g*s-co*temp)/(l*(4/3-mp*co*co/tot));
        const pdd=temp-mp*l*thdd*co/tot; return [pd,pdd,thd,thdd]; } }),
  };
  // 연속(Ac,Bc) → 이산(A,B), 1차 오일러 근사 (작은 dt)
  function discretize(Ac,Bc,dt){ const n=Ac.length; const A=mAdd(eye(n),mScale(Ac,dt)); const B=Bc.map(r=>r.map(v=>v*dt)); return {A,B}; }

  // 이산 LQR (리카티 반복) → {K, P}.  u=-Kx
  function dlqr(A,B,Q,R,iters){ iters=iters||200; let P=Q.map(r=>r.slice());
    let K=null; for(let it=0;it<iters;it++){ const Bt=mT(B), At=mT(A);
      const BtP=mMul(Bt,P); const S=mAdd(R,mMul(BtP,B)); const Si=mInv(S);
      K=mMul(mMul(Si,Bt),mMul(P,A));                       // K=(R+BᵀPB)⁻¹BᵀPA
      const AtP=mMul(At,P); const Pn=mAdd(Q, mSub(mMul(AtP,A), mMul(mMul(AtP,B),K)));
      let diff=0; for(let i=0;i<P.length;i++)for(let j=0;j<P.length;j++)diff=Math.max(diff,Math.abs(Pn[i][j]-P[i][j]));
      P=Pn; if(diff<1e-9)break; }
    return {K,P}; }
  // 유한지평 LQ 후진 sweep → 시변 게인 K_t (배열, 길이 N) + cost-to-go P_t
  function finiteLQ(A,B,Q,R,Qf,N){ const Ks=new Array(N), Ps=new Array(N+1); let P=Qf.map(r=>r.slice()); Ps[N]=P;
    for(let t=N-1;t>=0;t--){ const Bt=mT(B),At=mT(A); const BtP=mMul(Bt,P); const S=mAdd(R,mMul(BtP,B)); const Si=mInv(S);
      const K=mMul(mMul(Si,Bt),mMul(P,A)); Ks[t]=K; const AtP=mMul(At,P); P=mAdd(Q,mSub(mMul(AtP,A),mMul(mMul(AtP,B),K))); Ps[t]=P; }
    return {Ks,Ps}; }
  // 선형 롤아웃: x0에서 입력시퀀스 US 적용 → 상태궤적
  function rolloutLin(A,B,x0,US){ const xs=[x0.slice()]; let x=x0.slice(); for(let t=0;t<US.length;t++){ x=vAdd(mvMul(A,x),mvMul(B,US[t])); xs.push(x); } return xs; }
  // 유한지평 입력시퀀스 최적화 (투영경사). 박스제약 [umin,umax] (스칼라 입력 가정 m=1).
  // J = Σ (x-xref)ᵀQ(x-xref) + uᵀRu, x_{t+1}=Ax+Bu. xref 목표상태. 반환 {US, xs, J}
  function optU(A,B,x0,Q,R,N,xref,opts){ opts=opts||{}; const umin=opts.umin==null?-Infinity:opts.umin, umax=opts.umax==null?Infinity:opts.umax;
    const m=B[0].length; let US=opts.U0? opts.U0.map(u=>u.slice()) : Array.from({length:N},()=>new Array(m).fill(0));
    const alpha=opts.alpha||0.05, iters=opts.iters||200; const At=mT(A),Bt=mT(B);
    for(let it=0;it<iters;it++){ const xs=rolloutLin(A,B,x0,US);
      // adjoint: lambda_N=2Qf(x_N-xref)=2Q(x_N-xref); lambda_t=2Q(x_t-xref)+Aᵀ lambda_{t+1}
      let lam=vScale(mvMul(Q,vSub(xs[N],xref||xs[N].map(()=>0))),2); const grads=new Array(N);
      for(let t=N-1;t>=0;t--){ grads[t]=vAdd(vScale(mvMul(R,US[t]),2), mvMul(Bt,lam));
        lam=vAdd(vScale(mvMul(Q,vSub(xs[t],xref||xs[t].map(()=>0))),2), mvMul(At,lam)); }
      for(let t=0;t<N;t++)for(let j=0;j<m;j++){ US[t][j]-=alpha*grads[t][j]; US[t][j]=Math.max(umin,Math.min(umax,US[t][j])); } }
    const xs=rolloutLin(A,B,x0,US); return {US,xs,J:quadCost(xs,US,Q,R,xref)}; }

  // 후퇴지평 한 스텝: 현재 x에서 N지평 최적화 → 첫 입력 반환 + 예측궤적(고스트)
  function mpcStep(A,B,x,Q,R,N,xref,opts){ const r=optU(A,B,x,Q,R,N,xref,opts); return {u:r.US[0], pred:r.xs, US:r.US}; }

  // 2D 그리드 value iteration (cost-to-go 히트맵). states 2D, 이산 액션.
  // dyn(s,a)->s' (연속), cost(s,a). 격자 [x0..x1]×[y0..y1], nx×ny. 반환 V(nx×ny), 정책 act(nx×ny)
  function valueIter2D(dyn,cost,acts,grid,iters,gamma){ iters=iters||80; gamma=gamma==null?1:gamma;
    const {x0,x1,y0,y1,nx,ny}=grid; const dx=(x1-x0)/(nx-1),dy=(y1-y0)/(ny-1);
    const idx=(i,j)=>i*ny+j; const V=new Float64Array(nx*ny).fill(0); const act=new Int8Array(nx*ny);
    function bilinV(sx,sy){ let fi=(sx-x0)/dx, fj=(sy-y0)/dy; fi=Math.max(0,Math.min(nx-1,fi)); fj=Math.max(0,Math.min(ny-1,fj));
      const i0=Math.floor(fi),j0=Math.floor(fj),ax=fi-i0,ay=fj-j0; const i1=Math.min(nx-1,i0+1),j1=Math.min(ny-1,j0+1);
      return V[idx(i0,j0)]*(1-ax)*(1-ay)+V[idx(i1,j0)]*ax*(1-ay)+V[idx(i0,j1)]*(1-ax)*ay+V[idx(i1,j1)]*ax*ay; }
    for(let it=0;it<iters;it++){ const Vn=new Float64Array(nx*ny);
      for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){ const sx=x0+i*dx, sy=y0+j*dy; let best=Infinity,ba=0;
        for(let a=0;a<acts.length;a++){ const sp=dyn([sx,sy],acts[a]); const q=cost([sx,sy],acts[a])+gamma*bilinV(sp[0],sp[1]); if(q<best){best=q;ba=a;} }
        Vn[idx(i,j)]=best; act[idx(i,j)]=ba; }
      V.set(Vn); }
    return {V,act,grid}; }

  // 간단 1D 칼만(LQG용): 예측-보정. (추정 트랙 위임, 여기선 데모용 최소구현)
  function kf1(xhat,P,A,B,u,z,H,Qn,Rn){ // 1상태 스칼라 가정 확장은 페이지에서
    return null; }

  function __ocextra(){}
  // 유한지평 LQ 해석해: 후진 sweep 게인을 전진 롤아웃 → 무제약 최적 {US,xs}
  function lqSolve(A,B,x0,Q,R,Qf,N,xref){ const {Ks}=finiteLQ(A,B,Q,R,Qf||Q,N); const US=[],xs=[x0.slice()]; let x=x0.slice();
    for(let t=0;t<N;t++){ const e=xref?vSub(x,xref):x; const u=vScale(mvMul(Ks[t],e),-1); US.push(u); x=vAdd(mvMul(A,x),mvMul(B,u)); xs.push(x); } return {US,xs,J:quadCost(xs,US,Q,R,xref)}; }
  
  VZ.OC = { eye,mT,mMul,mvMul,mAdd,mSub,mScale,vAdd,vSub,vScale,vDot,mInv,quadCost,rk4,PLANTS,discretize,dlqr,finiteLQ,rolloutLin,optU,mpcStep,valueIter2D,lqSolve };

})(window);
