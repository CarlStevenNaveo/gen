/**
 * CE351 Numerical Solutions for CE — Modern Equation Solver Controller
 * Supports Newton-Raphson & Bisection, math symbol keypad, live preview,
 * theme-aware graph plotting, and Dark/Light mode.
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
    themeIcon: document.getElementById('theme-icon'),
    themeLabel: document.getElementById('theme-label'),

    form: document.getElementById('solver-form'),
    eqInput: document.getElementById('equation-input'),
    clearBtn: document.getElementById('clear-btn'),
    keypad: document.getElementById('math-keypad'),
    methodPills: Array.from(document.querySelectorAll('.method-pill')),
    exampleBtns: Array.from(document.querySelectorAll('.example-btn')),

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
    rootsContainer: document.getElementById('roots-container'),
    solutionNote: document.getElementById('solution-note'),

    canvas: document.getElementById('equation-canvas'),
    hoverReadout: document.getElementById('hover-readout'),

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

  // Theme handling
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    dom.themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
    dom.themeLabel.textContent = theme === 'dark' ? 'Light' : 'Dark';
    try {
      localStorage.setItem('ce351-theme', theme);
    } catch (_) {}
    graph.render();
  }

  dom.themeToggle.addEventListener('click', () => {
    const curr = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    applyTheme(curr === 'dark' ? 'light' : 'dark');
  });

  try {
    const savedTheme = localStorage.getItem('ce351-theme');
    if (savedTheme === 'dark') applyTheme('dark');
  } catch (_) {}

  // Insert symbol from keypad at current cursor position
  function insertSymbol(snippet) {
    const input = dom.eqInput;
    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const before = input.value.slice(0, start);
    const after = input.value.slice(end);
    input.value = before + snippet + after;
    const cursorPos = snippet.endsWith('()') ? start + snippet.length - 1 : start + snippet.length;
    input.focus();
    input.setSelectionRange(cursorPos, cursorPos);
    updateLivePreview();
  }

  function updateLivePreview() {
    const raw = dom.eqInput.value.trim();
    if (!raw) {
      dom.livePreview.classList.remove('is-error');
      dom.previewFx.textContent = 'f(x) = ... = 0';
      dom.previewDfx.textContent = 'f′(x) = ...';
      dom.eqTypeBadge.textContent = 'Ready';
      dom.eqTypeBadge.className = 'badge badge-primary';
      return null;
    }
    try {
      const parsed = MathParser.parseEquation(raw);
      dom.livePreview.classList.remove('is-error');
      dom.previewFx.textContent = `f(x) = ${parsed.fString} = 0`;
      dom.previewDfx.textContent = `f′(x) = ${parsed.dfString}`;
      dom.eqTypeBadge.textContent = parsed.classification.label;
      dom.eqTypeBadge.className = parsed.classification.isLinear
        ? 'badge badge-success'
        : 'badge badge-primary';
      return parsed;
    } catch (err) {
      dom.livePreview.classList.add('is-error');
      dom.previewFx.textContent = err.message;
      dom.previewDfx.textContent = '';
      dom.eqTypeBadge.textContent = 'Syntax Issue';
      dom.eqTypeBadge.className = 'badge badge-danger';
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
      info.steps.forEach((s) => {
        const li = document.createElement('li');
        li.textContent = s;
        dom.guideSteps.appendChild(li);
      });
    }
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
      dom.statusBadge.textContent = 'Check Inputs';
      dom.statusBadge.className = 'badge badge-danger';
      dom.solutionNote.textContent = 'Tip: Leave Optional Settings blank to use automatic root detection.';
      renderEmptyTable();
      graph.setData(parsed, [], 0);
      return;
    }

    if (out.status === 'identity' || out.status === 'contradiction' || out.status === 'none') {
      dom.statusBadge.textContent = out.status === 'identity' ? 'All Real x' : 'No Real Roots';
      dom.statusBadge.className = 'badge badge-gold';
      dom.solutionNote.textContent = out.message;
      renderEmptyTable();
      graph.setData(parsed, [], 0);
      return;
    }

    dom.statusBadge.textContent = parsed.classification.isLinear
      ? 'Exact Linear Match'
      : solutions.length > 1
        ? `${solutions.length} Real Roots Found`
        : 'Converged';
    dom.statusBadge.className = 'badge badge-success';

    solutions.forEach((sol, idx) => {
      const box = document.createElement('div');
      box.className = `root-box${idx === state.activeRootIndex ? ' active' : ''}`;
      box.setAttribute('role', 'button');
      box.tabIndex = 0;

      const lbl = document.createElement('div');
      lbl.className = 'root-label';
      lbl.textContent = solutions.length > 1 ? `Root x${idx + 1}` : 'Approximate Root';

      const val = document.createElement('div');
      val.className = 'root-value';
      val.textContent = `x ≈ ${fmtRoot(sol.root)}`;

      const chk = document.createElement('div');
      chk.className = 'root-check';
      chk.textContent = `Check: f(x) = ${fmtSci(parsed.f(sol.root))} · ${sol.iterations.length} step${sol.iterations.length === 1 ? '' : 's'}`;

      box.appendChild(lbl);
      box.appendChild(val);
      box.appendChild(chk);

      const selectRoot = () => {
        state.activeRootIndex = idx;
        renderSolutionAndTable();
      };
      box.addEventListener('click', selectRoot);
      box.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectRoot();
        }
      });

      dom.rootsContainer.appendChild(box);
    });

    const activeSol = solutions[state.activeRootIndex] || solutions[0];
    if (parsed.classification.isLinear) {
      dom.solutionNote.textContent = `Linear equation solved cleanly (exact analytical check: x = ${fmtRoot(parsed.classification.exactRoot)}).`;
    } else if (activeSol && activeSol.fallbackNote) {
      dom.solutionNote.textContent = activeSol.fallbackNote;
    } else {
      dom.solutionNote.textContent = out.message;
    }

    // Root selector tabs for table when multiple roots exist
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

    // Table headers & rows
    if (!activeSol || !activeSol.iterations.length) {
      renderEmptyTable();
    } else {
      const p = activeSol.initialParams || {};
      const isBisect = activeSol.method === 'bisection';
      dom.stepsMeta.textContent = isBisect
        ? `Bisection · Bracket [${fmtRoot(p.a)}, ${fmtRoot(p.b)}] · ${activeSol.iterations.length} iterations`
        : `Newton-Raphson · Initial guess x₀ = ${fmtRoot(p.x0)} · ${activeSol.iterations.length} iteration${activeSol.iterations.length === 1 ? '' : 's'}`;

      const cols = isBisect
        ? ['Iter', 'a', 'b', 'Midpoint c', 'f(c)', 'Error (%)']
        : ['Iter', 'xₙ', 'f(xₙ)', 'f′(xₙ)', 'xₙ₊₁', 'Error (%)'];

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

  function renderEmptyTable() {
    dom.stepsMeta.textContent = '';
    const tr = document.createElement('tr');
    const td = document.createElement('td');
    td.colSpan = 6;
    td.className = 'empty-cell';
    td.textContent = 'No iteration steps to display for this equation.';
    tr.appendChild(td);
    dom.tbody.appendChild(tr);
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

  // Event bindings
  dom.form.addEventListener('submit', (e) => {
    e.preventDefault();
    solve();
  });

  dom.eqInput.addEventListener('input', () => {
    updateLivePreview();
    const v = dom.eqInput.value.trim();
    dom.exampleBtns.forEach((b) => b.classList.toggle('active', b.dataset.eq === v));
  });

  dom.clearBtn.addEventListener('click', () => {
    dom.eqInput.value = '';
    dom.eqInput.focus();
    updateLivePreview();
    dom.exampleBtns.forEach((b) => b.classList.remove('active'));
  });

  dom.keypad.addEventListener('click', (e) => {
    const btn = e.target.closest('.key-btn');
    if (btn) insertSymbol(btn.dataset.insert);
  });

  dom.methodPills.forEach((pill) => {
    pill.addEventListener('click', () => {
      state.method = pill.dataset.method;
      dom.methodPills.forEach((p) => {
        const active = p === pill;
        p.classList.toggle('active', active);
        p.setAttribute('aria-checked', active ? 'true' : 'false');
      });
      updateMethodUI();
      solve();
    });
  });

  dom.exampleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      dom.eqInput.value = btn.dataset.eq;
      dom.x0Input.value = '';
      dom.aInput.value = '';
      dom.bInput.value = '';
      dom.exampleBtns.forEach((b) => b.classList.toggle('active', b === btn));
      solve();
    });
  });

  dom.tolSelect.addEventListener('change', solve);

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
        dom.copyBtn.textContent = 'Copied!';
        setTimeout(() => {
          dom.copyBtn.textContent = 'Copy Answer';
        }, 1500);
      });
    }
  });

  updateMethodUI();
  solve();
})();
