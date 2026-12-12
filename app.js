/**
 * CE351 Numerical Equation Solver — Application Controller
 * Connects equation workbench, Newton-Raphson & Bisection solvers,
 * verification metrics strip, interactive function plot, and convergence table.
 */
(function () {
  'use strict';

  const { MathParser, NumericalMethods, EquationGraph } = window.CE351;

  const state = {
    method: 'newton-raphson',
    parsed: null,
    output: null,
    activeRootIndex: 0
  };

  const dom = {
    themeToggle: document.getElementById('theme-toggle'),
    iconMoon: document.getElementById('icon-moon'),
    iconSun: document.getElementById('icon-sun'),
    themeLabel: document.getElementById('theme-label'),

    form: document.getElementById('solver-form'),
    eqInput: document.getElementById('equation-input'),
    clearBtn: document.getElementById('clear-btn'),
    keypad: document.getElementById('math-keypad'),
    segBtns: Array.from(document.querySelectorAll('.seg-btn')),
    presetBtns: Array.from(document.querySelectorAll('.preset')),

    livePreview: document.getElementById('live-preview'),
    previewFx: document.getElementById('preview-fx'),
    previewDfx: document.getElementById('preview-dfx'),
    eqTypeBadge: document.getElementById('eq-type-badge'),

    fieldX0: document.getElementById('field-x0'),
    fieldA: document.getElementById('field-a'),
    fieldB: document.getElementById('field-b'),
    x0Input: document.getElementById('x0-input'),
    aInput: document.getElementById('a-input'),
    bInput: document.getElementById('b-input'),
    tolSelect: document.getElementById('tol-select'),
    errorBox: document.getElementById('error-box'),

    statusBadge: document.getElementById('status-badge'),
    copyBtn: document.getElementById('copy-btn'),
    copyLabel: document.getElementById('copy-label'),
    rootsContainer: document.getElementById('roots-container'),
    metricsBar: document.getElementById('metrics-bar'),
    solutionNote: document.getElementById('solution-note'),

    canvas: document.getElementById('equation-canvas'),
    hoverReadout: document.getElementById('hover-readout'),
    zoomInBtn: document.getElementById('zoom-in-btn'),
    zoomOutBtn: document.getElementById('zoom-out-btn'),
    resetViewBtn: document.getElementById('reset-view-btn'),

    stepsMeta: document.getElementById('steps-meta'),
    rootSelector: document.getElementById('root-selector'),
    thead: document.getElementById('iteration-thead'),
    tbody: document.getElementById('iteration-tbody'),

    guideName: document.getElementById('guide-name'),
    guideTag: document.getElementById('guide-tag'),
    guideFormula: document.getElementById('guide-formula'),
    guideSummary: document.getElementById('guide-summary'),
    guideSteps: document.getElementById('guide-steps')
  };

  const graph = new EquationGraph(dom.canvas, dom.hoverReadout);

  function fmtRoot(val) {
    if (!Number.isFinite(val)) return 'N/A';
    if (Math.abs(val) < 1e-12) return '0';
    if (Math.abs(val - Math.round(val)) < 1e-9 && Math.abs(val) < 1e9) {
      return String(Math.round(val));
    }
    const abs = Math.abs(val);
    if (abs >= 1e7 || abs < 1e-5) return val.toExponential(6);
    return Number(val.toFixed(6)).toString();
  }

  function fmtNum(val) {
    if (val === null || val === undefined || !Number.isFinite(val)) return '—';
    if (Math.abs(val) === 0) return '0';
    const abs = Math.abs(val);
    if (abs >= 1e6 || abs < 1e-4) return val.toExponential(3);
    return val.toFixed(6);
  }

  function fmtSci(val) {
    if (!Number.isFinite(val)) return 'N/A';
    if (Math.abs(val) < 1e-15) return '0';
    if (Math.abs(val) < 1e-3 || Math.abs(val) >= 1e5) return val.toExponential(3);
    return Number(val.toFixed(6)).toString();
  }

  // Theme management
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const isDark = theme === 'dark';
    dom.iconMoon.classList.toggle('hidden', isDark);
    dom.iconSun.classList.toggle('hidden', !isDark);
    dom.themeLabel.textContent = isDark ? 'Light' : 'Dark';
    try {
      localStorage.setItem('ce351-theme', theme);
    } catch (_) {}
    graph.render();
  }

  dom.themeToggle.addEventListener('click', () => {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    applyTheme(isDark ? 'light' : 'dark');
  });

  try {
    if (localStorage.getItem('ce351-theme') === 'dark') applyTheme('dark');
  } catch (_) {}

  // Keypad symbol insertion
  function insertSymbol(snippet) {
    const input = dom.eqInput;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    input.value = input.value.slice(0, start) + snippet + input.value.slice(end);
    const pos = snippet.endsWith('()') ? start + snippet.length - 1 : start + snippet.length;
    input.focus();
    input.setSelectionRange(pos, pos);
    updateLivePreview();
  }

  function updateLivePreview() {
    const raw = dom.eqInput.value.trim();
    if (!raw) {
      dom.livePreview.classList.remove('is-error');
      dom.previewFx.textContent = 'f(x) = ... = 0';
      dom.previewDfx.textContent = 'f′(x) = ...';
      dom.eqTypeBadge.textContent = 'Awaiting Input';
      dom.eqTypeBadge.className = 'pill pill-neutral';
      return null;
    }
    try {
      const parsed = MathParser.parseEquation(raw);
      dom.livePreview.classList.remove('is-error');
      dom.previewFx.textContent = `f(x) = ${parsed.fString} = 0`;
      dom.previewDfx.textContent = `f′(x) = ${parsed.dfString}`;
      dom.eqTypeBadge.textContent = parsed.classification.label;
      dom.eqTypeBadge.className = parsed.classification.isLinear
        ? 'pill pill-success'
        : 'pill pill-neutral';
      return parsed;
    } catch (err) {
      dom.livePreview.classList.add('is-error');
      dom.previewFx.textContent = err.message;
      dom.previewDfx.textContent = '—';
      dom.eqTypeBadge.textContent = 'Syntax Error';
      dom.eqTypeBadge.className = 'pill pill-error';
      return null;
    }
  }

  function updateMethodUI() {
    const isBisection = state.method === 'bisection';
    dom.fieldX0.classList.toggle('hidden', isBisection);
    dom.fieldA.classList.toggle('hidden', !isBisection);
    dom.fieldB.classList.toggle('hidden', !isBisection);

    const info = NumericalMethods.METHOD_INFO[state.method];
    if (info) {
      dom.guideName.textContent = info.name;
      dom.guideTag.textContent = info.category;
      dom.guideFormula.textContent = info.formula;
      dom.guideSummary.textContent = info.summary;
      dom.guideSteps.textContent = '';
      info.steps.forEach((stepText) => {
        const li = document.createElement('li');
        li.textContent = stepText;
        dom.guideSteps.appendChild(li);
      });
    }
  }

  function renderMetrics(parsed, activeSol) {
    dom.metricsBar.textContent = '';
    if (!activeSol) {
      dom.metricsBar.classList.add('hidden');
      return;
    }
    dom.metricsBar.classList.remove('hidden');

    const residual = parsed.f(activeSol.root);
    const usedInfo = NumericalMethods.METHOD_INFO[activeSol.method];
    const items = [
      { k: 'Residual f(x)', v: fmtSci(residual) },
      parsed.classification.isLinear
        ? { k: 'Exact Analytical Check', v: `x = ${fmtRoot(parsed.classification.exactRoot)}` }
        : parsed.hasEquals && parsed.lhsFn && parsed.rhsFn
          ? { k: 'Verification (LHS = RHS)', v: `${fmtRoot(parsed.lhsFn(activeSol.root))} = ${fmtRoot(parsed.rhsFn(activeSol.root))}` }
          : { k: 'Convergence Tolerance', v: `ε = ${dom.tolSelect.value}` },
      { k: 'Iterations', v: `${activeSol.iterations.length} step${activeSol.iterations.length === 1 ? '' : 's'}` },
      { k: 'Method Applied', v: usedInfo ? usedInfo.shortName : activeSol.method }
    ];

    items.forEach((item) => {
      const cell = document.createElement('div');
      cell.className = 'metric-cell';
      const k = document.createElement('div');
      k.className = 'metric-k';
      k.textContent = item.k;
      const v = document.createElement('div');
      v.className = 'metric-v';
      v.textContent = item.v;
      cell.appendChild(k);
      cell.appendChild(v);
      dom.metricsBar.appendChild(cell);
    });
  }

  function renderEmptyTable() {
    dom.stepsMeta.textContent = '0 iterations';
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'empty-cell';
    td.textContent = 'No iteration steps to display for this equation.';
    tr.appendChild(td);
    dom.tbody.appendChild(tr);
  }

  function renderSolutionAndTable() {
    const out = state.output;
    const parsed = state.parsed;
    if (!out || !parsed) return;

    dom.rootsContainer.textContent = '';
    dom.rootSelector.textContent = '';
    dom.thead.textContent = '';
    dom.tbody.textContent = '';

    const solutions = out.solutions || [];

    if (out.status === 'error' && solutions.length === 0) {
      dom.statusBadge.textContent = 'Input Required';
      dom.statusBadge.className = 'pill pill-error';
      dom.solutionNote.textContent = 'Leave Solver Parameters blank to let the engine choose starting values automatically.';
      renderMetrics(parsed, null);
      renderEmptyTable();
      graph.setData(parsed, [], 0);
      return;
    }

    if (out.status === 'identity' || out.status === 'contradiction' || out.status === 'none') {
      dom.statusBadge.textContent = out.status === 'identity' ? 'All Real x' : 'No Real Roots';
      dom.statusBadge.className = 'pill pill-warn';
      dom.solutionNote.textContent = out.message;
      renderMetrics(parsed, null);
      renderEmptyTable();
      graph.setData(parsed, [], 0);
      return;
    }

    dom.statusBadge.textContent = parsed.classification.isLinear
      ? 'Exact Match'
      : solutions.length > 1
        ? `${solutions.length} Real Roots`
        : 'Converged';
    dom.statusBadge.className = 'pill pill-success';

    solutions.forEach((sol, idx) => {
      const card = document.createElement('div');
      card.className = `root-card${idx === state.activeRootIndex ? ' active' : ''}`;
      card.setAttribute('role', 'button');
      card.tabIndex = 0;

      const head = document.createElement('div');
      head.className = 'root-card-head';
      const dot = document.createElement('span');
      dot.className = 'status-dot';
      const lbl = document.createElement('span');
      lbl.textContent = solutions.length > 1 ? `Root x${idx + 1}` : 'Approximate Root';
      head.appendChild(dot);
      head.appendChild(lbl);

      const val = document.createElement('div');
      val.className = 'root-card-val';
      val.textContent = `x ≈ ${fmtRoot(sol.root)}`;

      card.appendChild(head);
      card.appendChild(val);

      const pick = () => {
        state.activeRootIndex = idx;
        renderSolutionAndTable();
      };
      card.addEventListener('click', pick);
      card.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick();
        }
      });

      dom.rootsContainer.appendChild(card);
    });

    const activeSol = solutions[state.activeRootIndex] || solutions[0];
    renderMetrics(parsed, activeSol);

    if (activeSol && activeSol.fallbackNote) {
      dom.solutionNote.textContent = activeSol.fallbackNote;
    } else if (parsed.classification.isLinear) {
      dom.solutionNote.textContent = `Solved linearly with verified exact root x = ${fmtRoot(parsed.classification.exactRoot)}.`;
    } else {
      dom.solutionNote.textContent = out.message;
    }

    if (solutions.length > 1) {
      dom.rootSelector.classList.remove('hidden');
      solutions.forEach((sol, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `root-tab${idx === state.activeRootIndex ? ' active' : ''}`;
        btn.textContent = `x${idx + 1} ≈ ${fmtRoot(sol.root)}`;
        btn.addEventListener('click', () => {
          state.activeRootIndex = idx;
          renderSolutionAndTable();
        });
        dom.rootSelector.appendChild(btn);
      });
    } else {
      dom.rootSelector.classList.add('hidden');
    }

    if (!activeSol || !activeSol.iterations.length) {
      renderEmptyTable();
    } else {
      const p = activeSol.initialParams || {};
      const isBisect = activeSol.method === 'bisection';
      dom.stepsMeta.textContent = isBisect
        ? `[${fmtRoot(p.a)}, ${fmtRoot(p.b)}] · ${activeSol.iterations.length} steps`
        : `x₀ = ${fmtRoot(p.x0)} · ${activeSol.iterations.length} step${activeSol.iterations.length === 1 ? '' : 's'}`;

      const cols = isBisect
        ? ['n', 'a', 'b', 'c', 'f(c)', '|εₐ| (%)']
        : ['n', 'xₙ', 'f(xₙ)', 'f′(xₙ)', 'xₙ₊₁', '|εₐ| (%)'];

      const htr = document.createElement('tr');
      cols.forEach((c) => {
        const th = document.createElement('th');
        th.textContent = c;
        htr.appendChild(th);
      });
      dom.thead.appendChild(htr);

      activeSol.iterations.forEach((step) => {
        const tr = document.createElement('tr');
        const vals = isBisect
          ? [
              String(step.iter),
              fmtNum(step.a),
              fmtNum(step.b),
              fmtNum(step.c),
              fmtSci(step.fc),
              step.relErrorPercent === null ? '—' : fmtSci(step.relErrorPercent)
            ]
          : [
              String(step.iter),
              fmtNum(step.x),
              fmtSci(step.fx),
              fmtSci(step.dfx),
              fmtNum(step.xNext),
              step.relErrorPercent === null ? '—' : fmtSci(step.relErrorPercent)
            ];
        vals.forEach((txt) => {
          const td = document.createElement('td');
          td.textContent = txt;
          tr.appendChild(td);
        });
        dom.tbody.appendChild(tr);
      });
    }

    graph.setData(parsed, solutions, state.activeRootIndex);
  }

  function solve() {
    dom.errorBox.classList.add('hidden');
    let parsed;
    try {
      parsed = MathParser.parseEquation(dom.eqInput.value);
    } catch (err) {
      updateLivePreview();
      dom.errorBox.textContent = err.message;
      dom.errorBox.classList.remove('hidden');
      return;
    }

    state.parsed = parsed;
    updateLivePreview();

    const tol = parseFloat(dom.tolSelect.value) || 1e-6;
    let mode = 'auto';
    let a, b, x0;

    if (state.method === 'bisection') {
      const aStr = dom.aInput.value.trim();
      const bStr = dom.bInput.value.trim();
      if (aStr !== '' && bStr !== '') {
        mode = 'manual';
        a = parseFloat(aStr);
        b = parseFloat(bStr);
      }
    } else {
      const x0Str = dom.x0Input.value.trim();
      if (x0Str !== '') {
        mode = 'manual';
        x0 = parseFloat(x0Str);
      }
    }

    const out = NumericalMethods.solveEquation(parsed, {
      method: state.method,
      mode,
      a,
      b,
      x0,
      tol,
      maxIter: 100
    });

    state.output = out;
    state.activeRootIndex = 0;

    if (out.status === 'error') {
      dom.errorBox.textContent = out.error;
      dom.errorBox.classList.remove('hidden');
    }

    renderSolutionAndTable();
  }

  // Event wiring
  dom.form.addEventListener('submit', (e) => {
    e.preventDefault();
    solve();
  });

  dom.eqInput.addEventListener('input', () => {
    updateLivePreview();
    const v = dom.eqInput.value.trim();
    dom.presetBtns.forEach((b) => b.classList.toggle('active', b.dataset.eq === v));
  });

  dom.clearBtn.addEventListener('click', () => {
    dom.eqInput.value = '';
    dom.eqInput.focus();
    updateLivePreview();
    dom.presetBtns.forEach((b) => b.classList.remove('active'));
  });

  dom.keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('.key');
    if (btn) insertSymbol(btn.dataset.insert);
  });

  dom.segBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      state.method = btn.dataset.method;
      dom.segBtns.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-checked', active ? 'true' : 'false');
      });
      updateMethodUI();
      solve();
    });
  });

  dom.presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      dom.eqInput.value = btn.dataset.eq;
      dom.x0Input.value = '';
      dom.aInput.value = '';
      dom.bInput.value = '';
      dom.presetBtns.forEach((b) => b.classList.toggle('active', b === btn));
      solve();
    });
  });

  dom.tolSelect.addEventListener('change', solve);

  dom.zoomInBtn.addEventListener('click', () => graph.zoomAt(0.75));
  dom.zoomOutBtn.addEventListener('click', () => graph.zoomAt(1.33));
  dom.resetViewBtn.addEventListener('click', () => graph.resetView());

  dom.copyBtn.addEventListener('click', () => {
    if (!state.parsed || !state.output) return;
    const sols = state.output.solutions || [];
    const lines = [
      `Equation: ${state.parsed.rawInput}`,
      `Method: ${NumericalMethods.METHOD_INFO[state.method].name}`
    ];
    if (sols.length) {
      sols.forEach((s, i) => {
        const lbl = sols.length > 1 ? `Root x${i + 1}` : 'Root x';
        lines.push(`${lbl} ≈ ${fmtRoot(s.root)} (f(x) = ${fmtSci(state.parsed.f(s.root))})`);
      });
    } else {
      lines.push(state.output.message);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(lines.join('\n')).then(() => {
        dom.copyLabel.textContent = 'Copied';
        setTimeout(() => {
          dom.copyLabel.textContent = 'Copy Result';
        }, 1500);
      });
    }
  });

  updateMethodUI();
  solve();
})();
