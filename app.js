/**
 * CE351 Numerical Solutions for CE — Simple Equation Solver Controller
 * Uses MathParser and Newton-Raphson Method from NumericalMethods.
 */
(function () {
  'use strict';

  const { MathParser, NumericalMethods } = window.CE351;

  const dom = {
    form: document.getElementById('solver-form'),
    eqInput: document.getElementById('equation-input'),
    x0Input: document.getElementById('x0-input'),
    tolSelect: document.getElementById('tol-select'),
    exampleBtns: Array.from(document.querySelectorAll('.example-btn')),
    errorBox: document.getElementById('error-box'),
    eqTypeBadge: document.getElementById('eq-type-badge'),
    standardForm: document.getElementById('standard-form'),
    rootsContainer: document.getElementById('roots-container'),
    solutionNote: document.getElementById('solution-note'),
    stepsMeta: document.getElementById('steps-meta'),
    rootSelector: document.getElementById('root-selector'),
    tbody: document.getElementById('iteration-tbody')
  };

  let currentParsed = null;
  let currentSolutions = [];
  let activeRootIndex = 0;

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

  function showError(msg) {
    dom.errorBox.textContent = msg;
    dom.errorBox.classList.remove('hidden');
  }

  function hideError() {
    dom.errorBox.classList.add('hidden');
  }

  function renderTable() {
    dom.tbody.textContent = '';
    dom.rootSelector.textContent = '';

    if (!currentSolutions.length) {
      dom.rootSelector.classList.add('hidden');
      dom.stepsMeta.textContent = '';
      const tr = document.createElement('tr');
      const td = document.createElement('td');
      td.colSpan = 6;
      td.className = 'empty-cell';
      td.textContent = 'No iteration steps to display for this equation.';
      tr.appendChild(td);
      dom.tbody.appendChild(tr);
      return;
    }

    if (currentSolutions.length > 1) {
      dom.rootSelector.classList.remove('hidden');
      currentSolutions.forEach((sol, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `root-tab${idx === activeRootIndex ? ' active' : ''}`;
        btn.textContent = `Root x${idx + 1} ≈ ${fmtRoot(sol.root)}`;
        btn.addEventListener('click', () => {
          activeRootIndex = idx;
          renderTable();
        });
        dom.rootSelector.appendChild(btn);
      });
    } else {
      dom.rootSelector.classList.add('hidden');
    }

    const sol = currentSolutions[activeRootIndex] || currentSolutions[0];
    const p = sol.initialParams || {};
    if (sol.method === 'newton-raphson') {
      dom.stepsMeta.textContent = `Initial guess x₀ = ${fmtRoot(p.x0)} · ${sol.iterations.length} iteration${sol.iterations.length === 1 ? '' : 's'}`;
    } else {
      dom.stepsMeta.textContent = `Safeguard Bisection [${fmtRoot(p.a)}, ${fmtRoot(p.b)}] · ${sol.iterations.length} iterations`;
    }

    sol.iterations.forEach((step) => {
      const tr = document.createElement('tr');
      const cells =
        sol.method === 'newton-raphson'
          ? [
              String(step.iter),
              fmtNum(step.x),
              fmtSci(step.fx),
              fmtSci(step.dfx),
              fmtNum(step.xNext),
              step.relErrorPercent === null ? '—' : fmtSci(step.relErrorPercent)
            ]
          : [
              String(step.iter),
              fmtNum(step.a),
              fmtSci(step.fc),
              '—',
              fmtNum(step.c),
              step.relErrorPercent === null ? '—' : fmtSci(step.relErrorPercent)
            ];

      cells.forEach((text) => {
        const td = document.createElement('td');
        td.textContent = text;
        tr.appendChild(td);
      });
      dom.tbody.appendChild(tr);
    });
  }

  function solve() {
    hideError();

    let parsed;
    try {
      parsed = MathParser.parseEquation(dom.eqInput.value);
    } catch (err) {
      showError(err.message);
      return;
    }

    currentParsed = parsed;
    dom.eqTypeBadge.textContent = parsed.classification.label;
    dom.standardForm.textContent = `Standard form: f(x) = ${parsed.fString} = 0   |   Derivative: f′(x) = ${parsed.dfString}`;

    const tol = parseFloat(dom.tolSelect.value) || 1e-6;
    const rawX0 = dom.x0Input.value.trim();
    const isManual = rawX0 !== '';

    const out = NumericalMethods.solveEquation(parsed, {
      method: 'newton-raphson',
      mode: isManual ? 'manual' : 'auto',
      x0: isManual ? parseFloat(rawX0) : undefined,
      tol,
      maxIter: 100
    });

    dom.rootsContainer.textContent = '';
    currentSolutions = out.solutions || [];
    activeRootIndex = 0;

    if (out.status === 'error') {
      showError(out.error);
      dom.solutionNote.textContent = 'Tip: Clear the custom Initial Guess (x₀) to let the solver choose automatically.';
      renderTable();
      return;
    }

    if (out.status === 'identity' || out.status === 'contradiction' || out.status === 'none') {
      dom.solutionNote.textContent = out.message;
      renderTable();
      return;
    }

    currentSolutions.forEach((sol, idx) => {
      const box = document.createElement('div');
      box.className = 'root-box';

      const lbl = document.createElement('div');
      lbl.className = 'root-label';
      lbl.textContent = currentSolutions.length > 1 ? `Root x${idx + 1}` : 'Approximate Root';

      const val = document.createElement('div');
      val.className = 'root-value';
      val.textContent = `x ≈ ${fmtRoot(sol.root)}`;

      const chk = document.createElement('div');
      chk.className = 'root-check';
      chk.textContent = `Check: f(x) = ${fmtSci(parsed.f(sol.root))}`;

      box.appendChild(lbl);
      box.appendChild(val);
      box.appendChild(chk);
      dom.rootsContainer.appendChild(box);
    });

    if (parsed.classification.isLinear) {
      dom.solutionNote.textContent = `Linear equation solved in 1 Newton-Raphson iteration (exact value: x = ${fmtRoot(parsed.classification.exactRoot)}).`;
    } else {
      dom.solutionNote.textContent = out.message;
    }

    renderTable();
  }

  dom.form.addEventListener('submit', (e) => {
    e.preventDefault();
    solve();
  });

  dom.tolSelect.addEventListener('change', solve);

  dom.exampleBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      dom.eqInput.value = btn.dataset.eq;
      dom.x0Input.value = '';
      dom.exampleBtns.forEach((b) => b.classList.toggle('active', b === btn));
      solve();
    });
  });

  dom.eqInput.addEventListener('input', () => {
    const val = dom.eqInput.value.trim();
    dom.exampleBtns.forEach((b) => b.classList.toggle('active', b.dataset.eq === val));
  });

  solve();
})();
