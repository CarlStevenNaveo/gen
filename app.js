/**
 * CE351 Numerical Equation Solver — Application Controller
 * Flow: 1. Equation Input -> 2. Numerical Solution Steps -> 3. Computed Solution & Step-by-Step Walkthrough
 */
(function () {
  'use strict';

  const { MathParser, NumericalMethods, EquationGraph } = window.CE351;

  const state = {
    method: 'newton-raphson',
    parsed: null,
    output: null,
    activeRootIndex: 0,
    expandAllWalkSteps: false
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

    methodHeadingName: document.getElementById('method-heading-name'),
    guideTag: document.getElementById('guide-tag'),
    guideFormula: document.getElementById('guide-formula'),
    guideName: document.getElementById('guide-name'),
    guideSummary: document.getElementById('guide-summary'),
    guideSteps: document.getElementById('guide-steps'),
    stepsMeta: document.getElementById('steps-meta'),
    rootSelector: document.getElementById('root-selector'),
    thead: document.getElementById('iteration-thead'),
    tbody: document.getElementById('iteration-tbody'),

    canvas: document.getElementById('equation-canvas'),
    hoverReadout: document.getElementById('hover-readout'),
    zoomInBtn: document.getElementById('zoom-in-btn'),
    zoomOutBtn: document.getElementById('zoom-out-btn'),
    resetViewBtn: document.getElementById('reset-view-btn'),

    statusBadge: document.getElementById('status-badge'),
    copyBtn: document.getElementById('copy-btn'),
    copyLabel: document.getElementById('copy-label'),
    walkthroughContainer: document.getElementById('walkthrough-container'),
    rootsContainer: document.getElementById('roots-container'),
    metricsBar: document.getElementById('metrics-bar'),
    solutionNote: document.getElementById('solution-note')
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

  // Theme management (default: dark blue + yellow; optional light toggle)
  function applyTheme(theme) {
    const isLight = theme === 'light';
    if (isLight) {
      document.documentElement.setAttribute('data-theme', 'light');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    dom.iconMoon.classList.toggle('hidden', !isLight);
    dom.iconSun.classList.toggle('hidden', isLight);
    dom.themeLabel.textContent = isLight ? 'Dark Blue' : 'Light';
    try {
      localStorage.setItem('ce351-theme-v2', isLight ? 'light' : 'dark-blue');
    } catch (_) {}
    graph.render();
  }

  dom.themeToggle.addEventListener('click', () => {
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    applyTheme(isLight ? 'dark-blue' : 'light');
  });

  try {
    if (localStorage.getItem('ce351-theme-v2') === 'light') applyTheme('light');
  } catch (_) {}

  // Smart keypad symbol insertion (never produces syntax errors on empty input!)
  function insertSymbol(btn) {
    const input = dom.eqInput;
    const kind = btn.dataset.kind || 'literal';
    const insertText = btn.dataset.insert || '';
    const emptyText = btn.dataset.empty || insertText;

    const start = input.selectionStart ?? input.value.length;
    const end = input.selectionEnd ?? input.value.length;
    const before = input.value.slice(0, start);
    const after = input.value.slice(end);
    const prevNonSpace = before.trimEnd().slice(-1);

    let snippet = insertText;
    let selStartOffset = snippet.length;
    let selEndOffset = snippet.length;

    if (kind === 'power') {
      // If empty or follows an operator/open-paren, prepend x so e.g. x² -> x^2
      const attachesToValue = /[0-9xX)eE]$/.test(prevNonSpace);
      snippet = attachesToValue ? insertText : emptyText;
      selStartOffset = snippet.length;
      selEndOffset = snippet.length;
    } else if (kind === 'func') {
      // Inserts e.g. sin(x) and highlights 'x' so user can either Solve immediately or overwrite 'x'
      const xIdx = snippet.lastIndexOf('(x)');
      if (xIdx !== -1) {
        selStartOffset = xIdx + 1;
        selEndOffset = xIdx + 2;
      }
    }

    input.value = before + snippet + after;
    input.focus();
    input.setSelectionRange(start + selStartOffset, start + selEndOffset);
    updateLivePreview();
    dom.presetBtns.forEach((b) => b.classList.toggle('active', b.dataset.eq === input.value.trim()));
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
      dom.methodHeadingName.textContent = info.shortName;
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

  // =========================================================================
  // Textbook Math Typesetting Helpers (Pure DOM — No innerHTML / No CDN risk)
  // =========================================================================

  function mSpan(cls, text) {
    const el = document.createElement('span');
    if (cls) el.className = cls;
    if (text !== undefined) el.textContent = text;
    return el;
  }

  function mVar(name) {
    return mSpan(name === 'f' ? 'mvar-f' : 'mvar', name);
  }

  function mPrime() {
    return mSpan('mprime', '′');
  }

  function mOp(symbol) {
    return mSpan('mop', symbol);
  }

  function mSup(baseNode, supContent) {
    const wrap = document.createElement('span');
    wrap.appendChild(typeof baseNode === 'string' ? document.createTextNode(baseNode) : baseNode);
    const sup = document.createElement('sup');
    if (typeof supContent === 'string') sup.textContent = supContent;
    else sup.appendChild(supContent);
    wrap.appendChild(sup);
    return wrap;
  }

  function mSub(baseNode, subContent) {
    const wrap = document.createElement('span');
    wrap.appendChild(typeof baseNode === 'string' ? document.createTextNode(baseNode) : baseNode);
    const sub = document.createElement('sub');
    const items = Array.isArray(subContent) ? subContent : [subContent];
    items.forEach((item) => {
      sub.appendChild(typeof item === 'string' ? document.createTextNode(item) : item);
    });
    wrap.appendChild(sub);
    return wrap;
  }

  function mFrac(numNodes, denNodes) {
    const frac = document.createElement('span');
    frac.className = 'mfrac';

    const num = document.createElement('span');
    num.className = 'mnum';
    (Array.isArray(numNodes) ? numNodes : [numNodes]).forEach((n) => {
      num.appendChild(typeof n === 'string' ? document.createTextNode(n) : n);
    });

    const den = document.createElement('span');
    den.className = 'mden';
    (Array.isArray(denNodes) ? denNodes : [denNodes]).forEach((n) => {
      den.appendChild(typeof n === 'string' ? document.createTextNode(n) : n);
    });

    frac.appendChild(num);
    frac.appendChild(den);
    return frac;
  }

  /**
   * Formats a number cleanly for textbook display (real minus signs, real × 10^k exponents).
   */
  function mNumNode(val, maxDec = 4) {
    const span = document.createElement('span');
    if (!Number.isFinite(val)) {
      span.textContent = 'undefined';
      return span;
    }
    if (Math.abs(val) < 1e-15) {
      span.textContent = '0';
      return span;
    }
    const neg = val < 0;
    const abs = Math.abs(val);

    if (abs < 1e-3 || abs >= 1e6) {
      const [mant, expStr] = abs.toExponential(3).split('e');
      const cleanMant = Number(mant).toString();
      const expNum = parseInt(expStr, 10);
      const signPrefix = neg ? '−' : '';
      span.appendChild(document.createTextNode(`${signPrefix}${cleanMant} × 10`));
      const sup = document.createElement('sup');
      sup.textContent = expNum < 0 ? `−${Math.abs(expNum)}` : String(expNum);
      span.appendChild(sup);
      return span;
    }

    const rounded = Number(abs.toFixed(maxDec)).toString();
    span.textContent = neg ? `−${rounded}` : rounded;
    return span;
  }

  function mChunk(...parts) {
    const span = document.createElement('span');
    span.className = 'math-chunk';
    parts.forEach((p) => {
      if (p === null || p === undefined) return;
      span.appendChild(typeof p === 'string' ? document.createTextNode(p) : p);
    });
    return span;
  }

  function mDisplay(...parts) {
    const outer = document.createElement('div');
    outer.className = 'math-display';
    const expr = document.createElement('span');
    expr.className = 'math-expr';
    parts.forEach((p) => {
      if (p === null || p === undefined) return;
      expr.appendChild(typeof p === 'string' ? document.createTextNode(p) : p);
    });
    outer.appendChild(expr);
    return outer;
  }

  function mInline(...parts) {
    const span = document.createElement('span');
    span.className = 'math-inline';
    parts.forEach((p) => {
      if (p === null || p === undefined) return;
      span.appendChild(typeof p === 'string' ? document.createTextNode(p) : p);
    });
    return span;
  }

  /**
   * Converts a MathParser AST directly into true textbook math DOM (vertical fractions,
   * superscripts, square root bars, italic variables, proper minus signs).
   */
  function renderAstToMath(node, parentPrec = 0) {
    if (!node) return document.createTextNode('');
    const wrapParen = (inner) => {
      const s = document.createElement('span');
      s.appendChild(document.createTextNode('('));
      s.appendChild(inner);
      s.appendChild(document.createTextNode(')'));
      return s;
    };

    switch (node.type) {
      case 'number':
        return mNumNode(node.value, 6);
      case 'const':
        return node.name === 'pi' ? document.createTextNode('π') : mVar(node.name);
      case 'var':
        return mVar('x');
      case 'unary': {
        const s = document.createElement('span');
        s.appendChild(document.createTextNode('−'));
        s.appendChild(renderAstToMath(node.arg, 3));
        return parentPrec > 3 ? wrapParen(s) : s;
      }
      case 'func': {
        if (node.name === 'sqrt') {
          const rad = mSpan('mrad');
          rad.appendChild(document.createTextNode('√'));
          const bar = mSpan('mrad-bar');
          bar.appendChild(renderAstToMath(node.arg, 0));
          rad.appendChild(bar);
          return rad;
        }
        const s = document.createElement('span');
        s.appendChild(mSpan('mfn', node.name));
        s.appendChild(document.createTextNode('('));
        s.appendChild(renderAstToMath(node.arg, 0));
        s.appendChild(document.createTextNode(')'));
        return s;
      }
      case 'binary': {
        if (node.op === '/') {
          return mFrac(renderAstToMath(node.left, 0), renderAstToMath(node.right, 0));
        }
        if (node.op === '^') {
          const baseNeedsParen =
            node.left.type === 'binary' || node.left.type === 'unary';
          const base = baseNeedsParen
            ? wrapParen(renderAstToMath(node.left, 0))
            : renderAstToMath(node.left, 4);
          return mSup(base, renderAstToMath(node.right, 0));
        }
        const precMap = { '+': 1, '-': 1, '*': 2 };
        const prec = precMap[node.op] || 0;
        const leftNode = renderAstToMath(node.left, prec);
        const rightNode = renderAstToMath(node.right, node.op === '-' ? prec + 1 : prec);
        const s = document.createElement('span');
        s.appendChild(leftNode);

        if (node.op === '*') {
          const leftIsNum = node.left.type === 'number';
          const rightCanAttach =
            node.right.type === 'var' ||
            node.right.type === 'const' ||
            node.right.type === 'func' ||
            (node.right.type === 'binary' &&
              node.right.op === '^' &&
              (node.right.left.type === 'var' || node.right.left.type === 'const'));
          if (!leftIsNum || !rightCanAttach) {
            s.appendChild(mOp('·'));
          }
        } else if (node.op === '-') {
          s.appendChild(mOp('−'));
        } else {
          s.appendChild(mOp('+'));
        }
        s.appendChild(rightNode);
        return prec < parentPrec ? wrapParen(s) : s;
      }
      default:
        return document.createTextNode('');
    }
  }

  function createSolStep(stepNum, boldLead, restProseNodes, mathNodes = [], subnoteText = '') {
    const li = document.createElement('li');
    li.className = 'sol-item';

    const num = document.createElement('div');
    num.className = 'sol-num';
    num.textContent = `${stepNum}.`;

    const content = document.createElement('div');
    content.className = 'sol-content';

    const prose = document.createElement('p');
    prose.className = 'sol-prose';
    const strong = document.createElement('strong');
    strong.textContent = boldLead;
    prose.appendChild(strong);
    (Array.isArray(restProseNodes) ? restProseNodes : [restProseNodes]).forEach((n) => {
      if (!n) return;
      prose.appendChild(typeof n === 'string' ? document.createTextNode(n) : n);
    });
    content.appendChild(prose);

    if (mathNodes.length > 0) {
      const stack = document.createElement('div');
      stack.className = 'sol-math-stack';
      mathNodes.forEach((m) => stack.appendChild(m));
      content.appendChild(stack);
    }

    if (subnoteText) {
      const note = document.createElement('p');
      note.className = 'sol-subnote';
      if (Array.isArray(subnoteText)) {
        subnoteText.forEach((n) => {
          if (!n) return;
          note.appendChild(typeof n === 'string' ? document.createTextNode(n) : n);
        });
      } else {
        note.textContent = subnoteText;
      }
      content.appendChild(note);
    }

    li.appendChild(num);
    li.appendChild(content);
    return li;
  }

  /**
   * Renders the textbook-style step-by-step math solution with centered vertical fractions.
   */
  function renderStepByStepWalkthrough(parsed, activeSol, solutionsCount) {
    dom.walkthroughContainer.textContent = '';
    if (!parsed || !activeSol || !activeSol.iterations || activeSol.iterations.length === 0) {
      return;
    }

    const isBisect = activeSol.method === 'bisection';
    const p = activeSol.initialParams || {};
    const iters = activeSol.iterations;

    // Top centered original equation banner (e.g., x^3 - 4x - 9 = 0 or 2x + 5 = 11)
    const banner = document.createElement('div');
    banner.className = 'sheet-equation-banner';
    if (parsed.hasEquals && parsed.lhsAst && parsed.rhsAst) {
      banner.appendChild(
        mDisplay(renderAstToMath(parsed.lhsAst), mOp('='), renderAstToMath(parsed.rhsAst))
      );
    } else {
      banner.appendChild(mDisplay(renderAstToMath(parsed.ast), mOp('='), '0'));
    }
    dom.walkthroughContainer.appendChild(banner);

    const ol = document.createElement('ol');
    ol.className = 'sol-steps';

    // Step 1: Standard form & method formula with clean textbook subscripts & vertical fraction
    if (isBisect) {
      const fa0 = parsed.f(p.a);
      const fb0 = parsed.f(p.b);
      const step1Math = [
        mDisplay(mVar('f'), '(', mVar('x'), ')', mOp('='), renderAstToMath(parsed.ast), mOp('='), '0'),
        mDisplay(
          mSub(mVar('c'), mVar('n')),
          mOp('='),
          mFrac([mVar('a'), mOp('+'), mVar('b')], '2')
        )
      ];
      ol.appendChild(
        createSolStep(
          1,
          'Set up standard form and initial bracket',
          [
            ' where ',
            mInline(mVar('f'), '(', mNumNode(p.a, 4), ') = ', mNumNode(fa0, 4)),
            ' and ',
            mInline(mVar('f'), '(', mNumNode(p.b, 4), ') = ', mNumNode(fb0, 4)),
            ' have opposite signs:'
          ],
          step1Math
        )
      );
    } else {
      const xn = () => mSub(mVar('x'), mVar('n'));
      const step1Math = [
        mDisplay(mVar('f'), '(', mVar('x'), ')', mOp('='), renderAstToMath(parsed.ast), mOp('='), '0'),
        mDisplay(mVar('f'), mPrime(), '(', mVar('x'), ')', mOp('='), renderAstToMath(parsed.derivativeAst)),
        mDisplay(
          mSub(mVar('x'), [mVar('n'), '+1']),
          mOp('='),
          xn(),
          mOp('−'),
          mFrac(
            [mVar('f'), '(', xn(), ')'],
            [mVar('f'), mPrime(), '(', xn(), ')']
          )
        )
      ];
      ol.appendChild(
        createSolStep(
          1,
          'Rewrite into standard form and derivative',
          [' using the Newton-Raphson iteration formula:'],
          step1Math
        )
      );
    }

    // Step 2..N: Iterations (collapse middle steps cleanly if > 5)
    const maxPreview = 5;
    const needsCollapse = iters.length > maxPreview && !state.expandAllWalkSteps;
    const shownIters = needsCollapse
      ? [...iters.slice(0, 3), null, iters[iters.length - 1]]
      : iters;

    let stepCounter = 2;

    shownIters.forEach((step) => {
      if (!step) {
        const ellipsisLi = document.createElement('li');
        ellipsisLi.className = 'sol-ellipsis-row';
        const dots = document.createElement('span');
        dots.textContent = `⋮   ${iters.length - 4} intermediate iterations omitted`;
        const toggleBtn = document.createElement('button');
        toggleBtn.type = 'button';
        toggleBtn.className = 'walk-toggle-btn';
        toggleBtn.textContent = `Show all ${iters.length} iterations`;
        toggleBtn.addEventListener('click', () => {
          state.expandAllWalkSteps = true;
          renderStepByStepWalkthrough(parsed, activeSol, solutionsCount);
        });
        ellipsisLi.appendChild(dots);
        ellipsisLi.appendChild(toggleBtn);
        ol.appendChild(ellipsisLi);
        return;
      }

      if (isBisect) {
        const sumAB = step.a + step.b;
        const eq = mDisplay(
          mChunk(
            mSub(mVar('c'), String(step.iter)),
            mOp('='),
            mFrac([mNumNode(step.a, 4), mOp('+'), mNumNode(step.b, 4)], '2')
          ),
          mChunk(mOp('='), mFrac(mNumNode(sumAB, 4), '2')),
          mChunk(mOp('≈'), mNumNode(step.c, 6))
        );
        const sideNodes =
          step.fa * step.fc < 0
            ? [
                mInline(mVar('f'), '(', mVar('c'), ') = ', mNumNode(step.fc, 4)),
                ' (opposite sign to ',
                mInline(mVar('f'), '(', mVar('a'), ')'),
                ') → keep ',
                mInline('[', mNumNode(step.a, 4), ', ', mNumNode(step.c, 4), ']')
              ]
            : [
                mInline(mVar('f'), '(', mVar('c'), ') = ', mNumNode(step.fc, 4)),
                ' (same sign as ',
                mInline(mVar('f'), '(', mVar('a'), ')'),
                ') → keep ',
                mInline('[', mNumNode(step.c, 4), ', ', mNumNode(step.b, 4), ']')
              ];
        if (step.relErrorPercent !== null) {
          sideNodes.push(' · ', mInline('|', mSub(mVar('ε'), 'a'), '| = ', mNumNode(step.relErrorPercent, 4), '%'));
        }

        ol.appendChild(
          createSolStep(
            stepCounter++,
            `Iteration ${step.iter}`,
            [' (midpoint of interval ', mInline('[', mNumNode(step.a, 4), ', ', mNumNode(step.b, 4), ']'), '):'],
            [eq],
            sideNodes
          )
        );
      } else {
        const delta = step.dfx !== 0 ? step.fx / step.dfx : 0;
        const isAlreadyExact = Math.abs(step.fx) <= 1e-13;
        let eq;
        if (isAlreadyExact) {
          eq = mDisplay(
            mChunk(mSub(mVar('x'), String(step.iter)), mOp('='), mNumNode(step.xNext, 6))
          );
        } else {
          // Grouped into atomic chunks so narrow screens only break cleanly before '=' or '≈'
          const deltaOp = delta < 0 ? '+' : '−';
          eq = mDisplay(
            mChunk(
              mSub(mVar('x'), String(step.iter)),
              mOp('='),
              mNumNode(step.x, 4),
              mOp('−'),
              mFrac(mNumNode(step.fx, 4), mNumNode(step.dfx, 4))
            ),
            mChunk(
              mOp('='),
              mNumNode(step.x, 4),
              mOp(deltaOp),
              mNumNode(Math.abs(delta), 4)
            ),
            mChunk(mOp('≈'), mNumNode(step.xNext, 6))
          );
        }

        const proseRest =
          step.iter === 1
            ? [' (starting from initial guess ', mInline(mSub(mVar('x'), '0'), ' = ', mNumNode(step.x, 4)), '):']
            : [' (using the newest estimate ', mInline(mSub(mVar('x'), String(step.iter - 1)), ' = ', mNumNode(step.x, 6)), '):'];

        const subnoteNodes =
          step.relErrorPercent !== null
            ? [
                'Approximate relative error: ',
                mInline('|', mSub(mVar('ε'), 'a'), '| = ', mNumNode(step.relErrorPercent, 4), '%')
              ]
            : '';

        ol.appendChild(
          createSolStep(stepCounter++, `Iteration ${step.iter}`, proseRest, [eq], subnoteNodes)
        );
      }
    });

    if (iters.length > maxPreview && state.expandAllWalkSteps) {
      const collapseLi = document.createElement('li');
      collapseLi.className = 'sol-ellipsis-row';
      const collapseBtn = document.createElement('button');
      collapseBtn.type = 'button';
      collapseBtn.className = 'walk-toggle-btn';
      collapseBtn.textContent = 'Show compact summary';
      collapseBtn.addEventListener('click', () => {
        state.expandAllWalkSteps = false;
        renderStepByStepWalkthrough(parsed, activeSol, solutionsCount);
      });
      collapseLi.appendChild(collapseBtn);
      ol.appendChild(collapseLi);
    }

    // Final Verification step (grouped cleanly so '≈ 0' and 'RHS = 0' never break awkwardly)
    const r = activeSol.root;
    const residual = parsed.f(r);
    const verifyMath = [
      mDisplay(
        mChunk(mVar('f'), '(', mNumNode(r, 6), ')'),
        mChunk(mOp('='), mNumNode(residual, 6)),
        mChunk(mOp('≈'), '0')
      )
    ];

    if (parsed.hasEquals && parsed.lhsFn && parsed.rhsFn) {
      verifyMath.push(
        mDisplay(
          mChunk(mSpan('mfn', 'LHS'), mOp('='), mNumNode(parsed.lhsFn(r), 6), ','),
          '\u00A0\u00A0',
          mChunk(mSpan('mfn', 'RHS'), mOp('='), mNumNode(parsed.rhsFn(r), 6))
        )
      );
    }

    const rootNode =
      solutionsCount > 1
        ? mInline(mSub(mVar('x'), String(state.activeRootIndex + 1)), ' ≈ ', mNumNode(r, 6))
        : mInline(mVar('x'), ' ≈ ', mNumNode(r, 6));
    ol.appendChild(
      createSolStep(
        stepCounter,
        'Verify the computed solution',
        [' by substituting ', rootNode, ' back into the equation:'],
        verifyMath
      )
    );

    dom.walkthroughContainer.appendChild(ol);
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
        ? { k: 'Exact Linear Check', v: `x = ${fmtRoot(parsed.classification.exactRoot)}` }
        : parsed.hasEquals && parsed.lhsFn && parsed.rhsFn
          ? { k: 'Balance Check', v: `${fmtRoot(parsed.lhsFn(activeSol.root))} = ${fmtRoot(parsed.rhsFn(activeSol.root))}` }
          : { k: 'Tolerance', v: `ε = ${dom.tolSelect.value}` },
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
    dom.stepsMeta.textContent = '0 steps';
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
    dom.walkthroughContainer.textContent = '';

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

    // Root selector tabs in Section 2 when multiple roots exist
    if (solutions.length > 1) {
      dom.rootSelector.classList.remove('hidden');
      solutions.forEach((sol, idx) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `root-tab${idx === state.activeRootIndex ? ' active' : ''}`;
        btn.textContent = `Root x${idx + 1} ≈ ${fmtRoot(sol.root)}`;
        btn.addEventListener('click', () => {
          state.activeRootIndex = idx;
          state.expandAllWalkSteps = false;
          renderSolutionAndTable();
        });
        dom.rootSelector.appendChild(btn);
      });
    } else {
      dom.rootSelector.classList.add('hidden');
    }

    const activeSol = solutions[state.activeRootIndex] || solutions[0];

    // Section 2: Convergence table + graph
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

    // Section 3: Step-by-Step Solution Walkthrough + Final Computed Root(s)
    renderStepByStepWalkthrough(parsed, activeSol, solutions.length);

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
        state.expandAllWalkSteps = false;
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

    renderMetrics(parsed, activeSol);

    if (activeSol && activeSol.fallbackNote) {
      dom.solutionNote.textContent = activeSol.fallbackNote;
    } else if (parsed.classification.isLinear) {
      dom.solutionNote.textContent = `Solved linearly with verified exact root x = ${fmtRoot(parsed.classification.exactRoot)}.`;
    } else {
      dom.solutionNote.textContent = out.message;
    }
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
      dom.statusBadge.textContent = 'Syntax Error';
      dom.statusBadge.className = 'pill pill-error';
      dom.walkthroughContainer.textContent = '';
      dom.rootsContainer.textContent = '';
      dom.metricsBar.textContent = '';
      dom.metricsBar.classList.add('hidden');
      dom.thead.textContent = '';
      dom.tbody.textContent = '';
      renderEmptyTable();
      dom.solutionNote.textContent = 'Fix the equation syntax above and click Compute Root.';
      graph.setData(null, [], 0);
      return;
    }

    state.parsed = parsed;
    state.expandAllWalkSteps = false;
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
    if (btn) insertSymbol(btn);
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
      `Standard Form: f(x) = ${state.parsed.fString} = 0`,
      `Method: ${NumericalMethods.METHOD_INFO[state.method].name}`
    ];
    if (sols.length) {
      sols.forEach((s, i) => {
        const lbl = sols.length > 1 ? `Root x${i + 1}` : 'Root x';
        lines.push(`${lbl} ≈ ${fmtRoot(s.root)} (f(x) = ${fmtSci(state.parsed.f(s.root))}, ${s.iterations.length} iterations)`);
      });
    } else {
      lines.push(state.output.message);
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(lines.join('\n')).then(() => {
        dom.copyLabel.textContent = 'Copied';
        setTimeout(() => {
          dom.copyLabel.textContent = 'Copy Solution';
        }, 1500);
      });
    }
  });

  // Tactile click ripple for interactive buttons
  document.addEventListener('pointerdown', (e) => {
    const btn = e.target.closest('.btn-primary, .btn-secondary, .seg-btn, .key, .preset, .tool-btn, .root-tab, .walk-toggle-btn');
    if (!btn) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const rect = btn.getBoundingClientRect();
    const size = Math.max(rect.width, rect.height);
    const ripple = document.createElement('span');
    ripple.className = 'btn-ripple';
    ripple.style.width = `${size}px`;
    ripple.style.height = `${size}px`;
    ripple.style.left = `${e.clientX - rect.left - size / 2}px`;
    ripple.style.top = `${e.clientY - rect.top - size / 2}px`;
    btn.appendChild(ripple);
    ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
  });

  updateMethodUI();
  solve();
})();
