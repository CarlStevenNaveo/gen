/**
 * CE351 Numerical Solutions for CE — Clean Theme-Aware Function Plotter
 * Draws y = f(x), axes, root markers, and live hover (x, f(x)) coordinates.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.CE351 = root.CE351 || {};
    root.CE351.EquationGraph = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function niceStep(range, targetTicks = 6) {
    if (!Number.isFinite(range) || range <= 0) return 1;
    const rough = range / targetTicks;
    const mag = Math.pow(10, Math.floor(Math.log10(rough)));
    const norm = rough / mag;
    const nice = norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10;
    return nice * mag;
  }

  function fmtTick(v) {
    if (Math.abs(v) < 1e-11) return '0';
    const abs = Math.abs(v);
    if (abs >= 1e4 || abs < 1e-3) return v.toExponential(1).replace('e+', 'e');
    return Number(v.toPrecision(4)).toString();
  }

  function fmtCoord(v) {
    if (!Number.isFinite(v)) return 'undefined';
    if (Math.abs(v) < 1e-12) return '0';
    const abs = Math.abs(v);
    if (abs >= 1e5 || abs < 1e-4) return v.toExponential(3);
    return Number(v.toFixed(4)).toString();
  }

  class EquationGraph {
    constructor(canvas, hoverEl) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.hoverEl = hoverEl || null;
      this.parsedEq = null;
      this.solutions = [];
      this.activeIndex = 0;
      this.view = { xMin: -6, xMax: 6, yMin: -6, yMax: 6 };
      this.hoverPoint = null;
      this.width = 0;
      this.height = 0;
      this.dpr = 1;

      this._bindEvents();
      this.resize();
    }

    _themeColors() {
      const styles = getComputedStyle(document.documentElement);
      const get = (k, fb) => (styles.getPropertyValue(k) || '').trim() || fb;
      return {
        bg: get('--canvas-bg', '#ffffff'),
        gridMinor: get('--grid-minor', '#f1f5f9'),
        gridMajor: get('--grid-major', '#e2e8f0'),
        axis: get('--axis-color', '#64748b'),
        curve: get('--curve-color', '#801830'),
        root: get('--success', '#0f766e'),
        text: get('--text-muted', '#64748b')
      };
    }

    _bindEvents() {
      const c = this.canvas;
      c.addEventListener('mousemove', (e) => {
        if (!this.parsedEq || !this.width) return;
        const rect = c.getBoundingClientRect();
        const px = e.clientX - rect.left;
        const x = this.view.xMin + (px / rect.width) * (this.view.xMax - this.view.xMin);
        const fx = this.parsedEq.f(x);
        this.hoverPoint = { x, fx };
        if (this.hoverEl) {
          this.hoverEl.textContent = `x = ${fmtCoord(x)}, f(x) = ${fmtCoord(fx)}`;
          this.hoverEl.classList.add('visible');
        }
        this.render();
      });

      c.addEventListener('mouseleave', () => {
        this.hoverPoint = null;
        if (this.hoverEl) this.hoverEl.classList.remove('visible');
        this.render();
      });

      if (typeof ResizeObserver !== 'undefined') {
        this._raf = null;
        this._ro = new ResizeObserver(() => {
          if (this._raf) cancelAnimationFrame(this._raf);
          this._raf = requestAnimationFrame(() => {
            this._raf = null;
            this.resize();
          });
        });
        this._ro.observe(c.parentElement);
      } else {
        window.addEventListener('resize', () => this.resize());
      }
    }

    resize() {
      const parent = this.canvas.parentElement;
      if (!parent) return;
      const w = Math.max(220, Math.floor(parent.clientWidth));
      const h = Math.max(220, Math.floor(parent.clientHeight));
      const dpr = window.devicePixelRatio || 1;
      if (this.width === w && this.height === h && this.dpr === dpr) return;

      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.width = w;
      this.height = h;
      this.dpr = dpr;
      this.render();
    }

    setData(parsedEq, solutions = [], activeIndex = 0) {
      this.parsedEq = parsedEq;
      this.solutions = solutions || [];
      this.activeIndex = activeIndex;
      this._autoFrame();
      this.render();
    }

    setActiveRoot(index) {
      this.activeIndex = index;
      this.render();
    }

    _autoFrame() {
      if (!this.parsedEq) {
        this.view = { xMin: -6, xMax: 6, yMin: -6, yMax: 6 };
        return;
      }

      const xs = this.solutions.map((s) => s.root).filter(Number.isFinite);
      let xMin = -6;
      let xMax = 6;
      if (xs.length > 0) {
        const minX = Math.min(...xs);
        const maxX = Math.max(...xs);
        const span = maxX - minX;
        const pad = span < 0.5 ? Math.max(2.5, Math.abs(minX) * 0.35 + 1.5) : span * 0.45 + 1.2;
        xMin = minX - pad;
        xMax = maxX + pad;
      }

      const ys = [];
      for (let i = 0; i <= 160; i++) {
        const x = xMin + (i / 160) * (xMax - xMin);
        const y = this.parsedEq.f(x);
        if (Number.isFinite(y) && Math.abs(y) < 1e7) ys.push(y);
      }

      let yMin = -5;
      let yMax = 5;
      if (ys.length > 4) {
        ys.sort((a, b) => a - b);
        let lo = Math.min(ys[Math.floor(ys.length * 0.05)], 0);
        let hi = Math.max(ys[Math.min(ys.length - 1, Math.ceil(ys.length * 0.95))], 0);
        const span = hi - lo;
        if (span < 1e-6) {
          lo -= 4;
          hi += 4;
        } else {
          lo -= span * 0.2;
          hi += span * 0.2;
        }
        yMin = lo;
        yMax = hi;
      }

      this.view = { xMin, xMax, yMin, yMax };
    }

    _xToPx(x) {
      return ((x - this.view.xMin) / (this.view.xMax - this.view.xMin)) * this.width;
    }

    _yToPx(y) {
      return ((this.view.yMax - y) / (this.view.yMax - this.view.yMin)) * this.height;
    }

    render() {
      const ctx = this.ctx;
      const w = this.width;
      const h = this.height;
      if (!ctx || !w || !h) return;

      const theme = this._themeColors();
      ctx.save();
      ctx.scale(this.dpr, this.dpr);

      ctx.fillStyle = theme.bg;
      ctx.fillRect(0, 0, w, h);

      this._drawGrid(ctx, w, h, theme);
      if (this.parsedEq) {
        this._drawCurve(ctx, w, h, theme);
        this._drawRoots(ctx, w, h, theme);
        this._drawHover(ctx, w, h, theme);
      }
      ctx.restore();
    }

    _drawGrid(ctx, w, h, theme) {
      const { xMin, xMax, yMin, yMax } = this.view;
      const xStep = niceStep(xMax - xMin, Math.max(5, Math.floor(w / 80)));
      const yStep = niceStep(yMax - yMin, Math.max(4, Math.floor(h / 60)));

      // Major grid
      ctx.strokeStyle = theme.gridMajor;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const xStart = Math.ceil(xMin / xStep) * xStep;
      for (let x = xStart; x <= xMax; x += xStep) {
        const px = Math.round(this._xToPx(x)) + 0.5;
        ctx.moveTo(px, 0);
        ctx.lineTo(px, h);
      }
      const yStart = Math.ceil(yMin / yStep) * yStep;
      for (let y = yStart; y <= yMax; y += yStep) {
        const py = Math.round(this._yToPx(y)) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(w, py);
      }
      ctx.stroke();

      // Principal axes
      const zeroY = this._yToPx(0);
      const zeroX = this._xToPx(0);
      ctx.strokeStyle = theme.axis;
      ctx.lineWidth = 1.5;
      if (zeroY >= 0 && zeroY <= h) {
        ctx.beginPath();
        ctx.moveTo(0, Math.round(zeroY) + 0.5);
        ctx.lineTo(w, Math.round(zeroY) + 0.5);
        ctx.stroke();
      }
      if (zeroX >= 0 && zeroX <= w) {
        ctx.beginPath();
        ctx.moveTo(Math.round(zeroX) + 0.5, 0);
        ctx.lineTo(Math.round(zeroX) + 0.5, h);
        ctx.stroke();
      }

      // Tick labels
      ctx.fillStyle = theme.text;
      ctx.font = '10.5px "JetBrains Mono", Consolas, monospace';

      const xLblY = Math.min(h - 14, Math.max(10, zeroY + 6));
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let x = xStart; x <= xMax; x += xStep) {
        if (Math.abs(x) < xStep * 1e-4 && zeroX >= 0 && zeroX <= w) continue;
        const px = this._xToPx(x);
        if (px < 20 || px > w - 20) continue;
        ctx.fillText(fmtTick(x), px, xLblY);
      }

      const yLblX = Math.max(6, Math.min(w - 40, zeroX + 6));
      ctx.textAlign = zeroX > w - 50 ? 'right' : 'left';
      ctx.textBaseline = 'middle';
      for (let y = yStart; y <= yMax; y += yStep) {
        if (Math.abs(y) < yStep * 1e-4) continue;
        const py = this._yToPx(y);
        if (py < 12 || py > h - 12) continue;
        ctx.fillText(fmtTick(y), zeroX > w - 50 ? w - 6 : yLblX, py);
      }
    }

    _drawCurve(ctx, w, h, theme) {
      const { xMin, xMax, yMin, yMax } = this.view;
      const ySpan = yMax - yMin;
      const steps = Math.min(900, Math.max(420, Math.floor(w * 1.5)));

      ctx.strokeStyle = theme.curve;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();

      let drawing = false;
      let prevY = null;
      for (let i = 0; i <= steps; i++) {
        const x = xMin + (i / steps) * (xMax - xMin);
        const y = this.parsedEq.f(x);
        if (!Number.isFinite(y) || Math.abs(y) > Math.max(1e6, ySpan * 100)) {
          drawing = false;
          prevY = null;
          continue;
        }
        if (prevY !== null && Math.abs(y - prevY) > ySpan * 4.5) {
          drawing = false;
        }
        const px = this._xToPx(x);
        const py = this._yToPx(y);
        if (py < -h * 2 || py > h * 3) {
          drawing = false;
          prevY = y;
          continue;
        }
        if (!drawing) {
          ctx.moveTo(px, py);
          drawing = true;
        } else {
          ctx.lineTo(px, py);
        }
        prevY = y;
      }
      ctx.stroke();
    }

    _drawRoots(ctx, w, h, theme) {
      const zeroY = this._yToPx(0);
      if (zeroY < -20 || zeroY > h + 20) return;

      this.solutions.forEach((sol, idx) => {
        if (!Number.isFinite(sol.root)) return;
        const px = this._xToPx(sol.root);
        if (px < -10 || px > w + 10) return;

        const isActive = idx === this.activeIndex;
        if (isActive) {
          ctx.beginPath();
          ctx.arc(px, zeroY, 10, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(15, 118, 110, 0.22)';
          ctx.fill();
        }

        ctx.beginPath();
        ctx.arc(px, zeroY, isActive ? 5.5 : 4.5, 0, Math.PI * 2);
        ctx.fillStyle = theme.root;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = theme.bg;
        ctx.stroke();

        // Root pill label
        const label = `x ≈ ${fmtCoord(sol.root)}`;
        ctx.font = '600 10.5px "JetBrains Mono", Consolas, monospace';
        const tw = ctx.measureText(label).width;
        const bw = tw + 12;
        const bh = 20;
        const bx = Math.max(6, Math.min(w - bw - 6, px - bw / 2));
        const by = zeroY > 34 ? zeroY - 30 : zeroY + 13;

        ctx.fillStyle = isActive ? '#0f766e' : '#334155';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(bx, by, bw, bh, 5) : ctx.rect(bx, by, bw, bh);
        ctx.fill();

        ctx.fillStyle = '#ffffff';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, bx + bw / 2, by + bh / 2 + 0.5);
      });
    }

    _drawHover(ctx, w, h, theme) {
      if (!this.hoverPoint || !Number.isFinite(this.hoverPoint.fx)) return;
      const px = this._xToPx(this.hoverPoint.x);
      const py = this._yToPx(this.hoverPoint.fx);
      if (py < 0 || py > h) return;

      ctx.save();
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.45)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
      ctx.restore();

      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fillStyle = theme.curve;
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = theme.bg;
      ctx.stroke();
    }
  }

  return EquationGraph;
});
