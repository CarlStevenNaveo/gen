/**
 * CE351 Numerical Solutions for CE — Root-Finding Numerical Methods Engine
 * Implements Bisection, False Position (Regula Falsi), Newton-Raphson, and Secant methods,
 * plus automatic multi-scale root detection for linear and nonlinear equations.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.CE351 = root.CE351 || {};
    root.CE351.NumericalMethods = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const METHOD_INFO = {
    'newton-raphson': {
      id: 'newton-raphson',
      name: 'Newton-Raphson Method',
      shortName: 'Newton-Raphson',
      category: 'Open Method',
      formula: 'xₙ₊₁ = xₙ − f(xₙ) / f′(xₙ)',
      convergence: 'Quadratic (very fast near the root)',
      requires: 'One initial guess x₀ and derivative f′(x)',
      summary:
        'Uses the tangent line at the current estimate xₙ to project where the curve crosses the x-axis. Because each step follows the local slope, the number of accurate digits roughly doubles each iteration.',
      steps: [
        'Rewrite the equation in standard root-finding form f(x) = 0 and find its derivative f′(x).',
        'Choose an initial guess x₀ reasonably close to the root.',
        'Compute the next estimate using xₙ₊₁ = xₙ − f(xₙ) / f′(xₙ).',
        'Calculate the approximate relative error |εₐ| = |(xₙ₊₁ − xₙ) / xₙ₊₁| × 100%.',
        'Repeat until |f(xₙ₊₁)| or the relative error falls below the tolerance ε.'
      ],
      pros: 'Fastest standard method (quadratic convergence); solves any linear equation in exactly 1 iteration.',
      cons: 'Can diverge if f′(xₙ) ≈ 0 or if the initial guess x₀ is far from the root.'
    },
    bisection: {
      id: 'bisection',
      name: 'Bisection Method',
      shortName: 'Bisection',
      category: 'Bracketing Method',
      formula: 'c = (a + b) / 2',
      convergence: 'Linear (halves the interval every iteration)',
      requires: 'Interval [a, b] where f(a)·f(b) < 0',
      summary:
        'Repeatedly cuts a valid bracketing interval [a, b] in half and keeps the subinterval where f(x) changes sign. By the Intermediate Value Theorem, convergence to a root is guaranteed for continuous functions.',
      steps: [
        'Choose lower bound a and upper bound b such that f(a) and f(b) have opposite signs (f(a)·f(b) < 0).',
        'Compute the midpoint c = (a + b) / 2 and evaluate f(c).',
        'If f(a)·f(c) < 0, the root lies in [a, c] so set b = c; otherwise set a = c.',
        'Compute the approximate error and check against tolerance ε.',
        'Repeat until the interval width or |f(c)| satisfies the stopping criterion.'
      ],
      pros: 'Guaranteed to converge whenever f(x) is continuous and f(a)·f(b) < 0; never diverges.',
      cons: 'Slower than open methods and cannot find tangent roots where the curve does not cross the x-axis.'
    },
    'false-position': {
      id: 'false-position',
      name: 'False Position (Regula Falsi)',
      shortName: 'False Position',
      category: 'Bracketing Method',
      formula: 'xᵣ = b − f(b)(a − b) / (f(a) − f(b))',
      convergence: 'Superlinear (can slow down on highly curved functions)',
      requires: 'Interval [a, b] where f(a)·f(b) < 0',
      summary:
        'Connects the bracket endpoints (a, f(a)) and (b, f(b)) with a straight line (secant chord) and uses its x-intercept xᵣ as the improved root estimate instead of the plain midpoint.',
      steps: [
        'Choose [a, b] such that f(a)·f(b) < 0.',
        'Compute the linear-interpolation root xᵣ = b − f(b)(a − b) / (f(a) − f(b)).',
        'Evaluate f(xᵣ). Replace whichever endpoint has the same sign as f(xᵣ).',
        'Compute the approximate relative error |εₐ| between consecutive xᵣ values.',
        'Repeat until |f(xᵣ)| or the error meets the tolerance ε.'
      ],
      pros: 'Always stays inside the bracket like Bisection, and solves linear equations in 1 iteration.',
      cons: 'One endpoint can stay fixed ("one-sided stagnation") on strongly concave/convex curves.'
    },
    secant: {
      id: 'secant',
      name: 'Secant Method',
      shortName: 'Secant',
      category: 'Open Method',
      formula: 'xₙ₊₁ = xₙ − f(xₙ)(xₙ − xₙ₋₁) / (f(xₙ) − f(xₙ₋₁))',
      convergence: 'Superlinear (order ≈ 1.618, golden ratio)',
      requires: 'Two initial guesses x₀ and x₁ (no derivative needed)',
      summary:
        'Approximates the derivative in Newton-Raphson using a finite-difference secant line through the two most recent points. Nearly as fast as Newton-Raphson without needing to differentiate f(x).',
      steps: [
        'Choose two distinct initial estimates x₀ and x₁.',
        'Evaluate f(x₀) and f(x₁) and draw the secant line through both points.',
        'Find its x-intercept: xₙ₊₁ = xₙ − f(xₙ)(xₙ − xₙ₋₁) / (f(xₙ) − f(xₙ₋₁)).',
        'Shift xₙ₋₁ ← xₙ and xₙ ← xₙ₊₁, then compute the relative error |εₐ|.',
        'Repeat until convergence or maximum iterations.'
      ],
      pros: 'Fast convergence without needing symbolic or analytical derivatives; solves linear equations in 1 step.',
      cons: 'Does not guarantee bracketing and can diverge if f(xₙ) ≈ f(xₙ₋₁) or guesses are poor.'
    }
  };

  function computeErrors(xNew, xOld) {
    if (xOld === null || xOld === undefined || !Number.isFinite(xOld)) {
      return { absError: null, relError: null, relErrorPercent: null };
    }
    const absError = Math.abs(xNew - xOld);
    const denom = Math.abs(xNew) > 1e-12 ? Math.abs(xNew) : 1;
    const relError = absError / denom;
    return {
      absError,
      relError,
      relErrorPercent: relError * 100
    };
  }

  /**
   * 1. Bisection Method
   */
  function bisection(f, aInit, bInit, tol = 1e-6, maxIter = 100) {
    let a = Number(aInit);
    let b = Number(bInit);

    if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) {
      return {
        method: 'bisection',
        converged: false,
        error: 'Please enter two distinct finite bracket endpoints a and b.',
        iterations: []
      };
    }
    if (a > b) {
      [a, b] = [b, a];
    }

    let fa = f(a);
    let fb = f(b);

    if (!Number.isFinite(fa) || !Number.isFinite(fb)) {
      return {
        method: 'bisection',
        converged: false,
        error: `f(x) is undefined at bracket endpoint(s): f(${a}) = ${fa}, f(${b}) = ${fb}. Choose an interval inside the function's domain.`,
        iterations: []
      };
    }

    if (Math.abs(fa) <= 1e-13) {
      return {
        method: 'bisection',
        converged: true,
        root: a,
        fx: fa,
        iterations: [{ iter: 1, a, b, c: a, fa, fb, fc: fa, absError: 0, relErrorPercent: 0 }],
        initialParams: { a, b },
        message: 'Lower bound a is already an exact root.'
      };
    }
    if (Math.abs(fb) <= 1e-13) {
      return {
        method: 'bisection',
        converged: true,
        root: b,
        fx: fb,
        iterations: [{ iter: 1, a, b, c: b, fa, fb, fc: fb, absError: 0, relErrorPercent: 0 }],
        initialParams: { a, b },
        message: 'Upper bound b is already an exact root.'
      };
    }

    if (fa * fb > 0) {
      return {
        method: 'bisection',
        converged: false,
        error: `Invalid bracket [${a}, ${b}]: f(a) = ${fa.toPrecision(4)} and f(b) = ${fb.toPrecision(4)} have the same sign. Bisection requires f(a)·f(b) < 0.`,
        iterations: [],
        initialParams: { a, b }
      };
    }

    const iterations = [];
    let prevC = null;
    let c = (a + b) / 2;
    let fc = f(c);
    let converged = false;
    let warning = null;

    for (let iter = 1; iter <= maxIter; iter++) {
      c = (a + b) / 2;
      fc = f(c);

      if (!Number.isFinite(fc)) {
        return {
          method: 'bisection',
          converged: false,
          error: `Discontinuity or undefined value encountered at x = ${c.toPrecision(6)} (iteration ${iter}).`,
          iterations,
          initialParams: { a: aInit, b: bInit }
        };
      }

      const { absError, relError, relErrorPercent } = computeErrors(c, prevC);
      const halfWidth = Math.abs(b - a) / 2;

      iterations.push({
        iter,
        a,
        b,
        c,
        fa,
        fb,
        fc,
        halfWidth,
        absError,
        relErrorPercent
      });

      const residualSmall = Math.abs(fc) <= Math.max(tol * 100, 1e-3);
      const absTolTarget = Math.max(tol, Math.abs(c) * 1e-12);
      if (Math.abs(fc) <= Math.min(tol, 1e-12) || (iter > 1 && halfWidth <= absTolTarget && residualSmall)) {
        converged = true;
        break;
      }

      if (halfWidth <= 1e-15) {
        if (Math.abs(fc) > 1e-2) {
          warning = `Interval collapsed near x ≈ ${c.toPrecision(6)} with |f(x)| = ${Math.abs(fc).toExponential(2)}. This looks like a vertical asymptote or jump discontinuity, not a root.`;
          converged = false;
        } else {
          converged = true;
        }
        break;
      }

      if (fa * fc < 0) {
        b = c;
        fb = fc;
      } else {
        a = c;
        fa = fc;
      }
      prevC = c;
    }

    if (!converged && !warning && Math.abs(fc) > 1e-2 && Math.abs(b - a) < 1e-4) {
      warning = `Interval shrank around x ≈ ${c.toPrecision(6)} but |f(x)| remained large (${Math.abs(fc).toExponential(2)}). Check for an asymptote or discontinuity.`;
    }

    return {
      method: 'bisection',
      converged,
      root: c,
      fx: fc,
      iterations,
      initialParams: { a: Math.min(aInit, bInit), b: Math.max(aInit, bInit) },
      warning,
      error: !converged && warning ? warning : null,
      message: converged
        ? `Converged in ${iterations.length} iteration${iterations.length === 1 ? '' : 's'}.`
        : warning || `Reached maximum of ${maxIter} iterations (best estimate x ≈ ${c.toPrecision(7)}).`
    };
  }

  /**
   * 2. False Position (Regula Falsi) Method
   */
  function falsePosition(f, aInit, bInit, tol = 1e-6, maxIter = 100) {
    let a = Number(aInit);
    let b = Number(bInit);

    if (!Number.isFinite(a) || !Number.isFinite(b) || a === b) {
      return {
        method: 'false-position',
        converged: false,
        error: 'Please enter two distinct finite bracket endpoints a and b.',
        iterations: []
      };
    }
    if (a > b) {
      [a, b] = [b, a];
    }

    let fa = f(a);
    let fb = f(b);

    if (!Number.isFinite(fa) || !Number.isFinite(fb)) {
      return {
        method: 'false-position',
        converged: false,
        error: `f(x) is undefined at bracket endpoint(s): f(${a}) = ${fa}, f(${b}) = ${fb}.`,
        iterations: []
      };
    }

    if (Math.abs(fa) <= 1e-13) {
      return {
        method: 'false-position',
        converged: true,
        root: a,
        fx: fa,
        iterations: [{ iter: 1, a, b, c: a, fa, fb, fc: fa, absError: 0, relErrorPercent: 0 }],
        initialParams: { a, b },
        message: 'Lower bound a is already an exact root.'
      };
    }
    if (Math.abs(fb) <= 1e-13) {
      return {
        method: 'false-position',
        converged: true,
        root: b,
        fx: fb,
        iterations: [{ iter: 1, a, b, c: b, fa, fb, fc: fb, absError: 0, relErrorPercent: 0 }],
        initialParams: { a, b },
        message: 'Upper bound b is already an exact root.'
      };
    }

    if (fa * fb > 0) {
      return {
        method: 'false-position',
        converged: false,
        error: `Invalid bracket [${a}, ${b}]: f(a) = ${fa.toPrecision(4)} and f(b) = ${fb.toPrecision(4)} have the same sign. False Position requires f(a)·f(b) < 0.`,
        iterations: [],
        initialParams: { a, b }
      };
    }

    const iterations = [];
    let prevC = null;
    let c = a;
    let fc = fa;
    let converged = false;
    let stuckCountA = 0;
    let stuckCountB = 0;

    for (let iter = 1; iter <= maxIter; iter++) {
      const denom = fa - fb;
      if (Math.abs(denom) < 1e-15) {
        return {
          method: 'false-position',
          converged: false,
          error: 'Division by zero encountered because f(a) ≈ f(b).',
          iterations,
          initialParams: { a: aInit, b: bInit }
        };
      }

      c = b - (fb * (a - b)) / (fa - fb);
      fc = f(c);

      if (!Number.isFinite(fc)) {
        return {
          method: 'false-position',
          converged: false,
          error: `Discontinuity or undefined value encountered at x = ${c.toPrecision(6)}.`,
          iterations,
          initialParams: { a: aInit, b: bInit }
        };
      }

      const { absError, relError, relErrorPercent } = computeErrors(c, prevC);

      iterations.push({
        iter,
        a,
        b,
        c,
        fa,
        fb,
        fc,
        absError,
        relErrorPercent
      });

      const residualSmall = Math.abs(fc) <= Math.max(tol * 100, 1e-3);
      if (Math.abs(fc) <= Math.min(tol, 1e-12) || (iter > 1 && relError <= tol && residualSmall)) {
        converged = true;
        break;
      }

      if (fa * fc < 0) {
        b = c;
        fb = fc;
        stuckCountA++;
        stuckCountB = 0;
      } else {
        a = c;
        fa = fc;
        stuckCountB++;
        stuckCountA = 0;
      }
      prevC = c;
    }

    const stagnationNote =
      !converged && (stuckCountA > 15 || stuckCountB > 15)
        ? ' Note: Classic False Position experienced one-sided stagnation on this curve; try Bisection or Newton-Raphson for faster convergence.'
        : '';

    return {
      method: 'false-position',
      converged,
      root: c,
      fx: fc,
      iterations,
      initialParams: { a: Math.min(aInit, bInit), b: Math.max(aInit, bInit) },
      warning: !converged && stagnationNote ? stagnationNote.trim() : null,
      message: converged
        ? `Converged in ${iterations.length} iteration${iterations.length === 1 ? '' : 's'}.`
        : `Reached maximum of ${maxIter} iterations (best estimate x ≈ ${c.toPrecision(7)}).${stagnationNote}`
    };
  }

  /**
   * 3. Newton-Raphson Method
   */
  function newtonRaphson(f, df, x0Init, tol = 1e-6, maxIter = 100) {
    let x = Number(x0Init);
    if (!Number.isFinite(x)) {
      return {
        method: 'newton-raphson',
        converged: false,
        error: 'Please enter a valid finite initial guess x₀.',
        iterations: []
      };
    }

    const iterations = [];
    let converged = false;

    for (let iter = 1; iter <= maxIter; iter++) {
      const fx = f(x);
      if (!Number.isFinite(fx)) {
        return {
          method: 'newton-raphson',
          converged: false,
          error: `f(x) became undefined at x = ${x.toPrecision(6)} (iteration ${iter}). Try a different initial guess x₀.`,
          iterations,
          initialParams: { x0: x0Init }
        };
      }

      const dfx = df(x);
      if (Math.abs(fx) <= 1e-13) {
        iterations.push({
          iter,
          x,
          fx,
          dfx: Number.isFinite(dfx) ? dfx : 0,
          xNext: x,
          fxNext: fx,
          absError: 0,
          relErrorPercent: 0
        });
        converged = true;
        break;
      }

      if (!Number.isFinite(dfx) || Math.abs(dfx) < 1e-14) {
        return {
          method: 'newton-raphson',
          converged: false,
          error: `Derivative f′(x) ≈ 0 at x = ${x.toPrecision(6)} (horizontal tangent). Try a different initial guess x₀ or use Bisection.`,
          iterations,
          initialParams: { x0: x0Init }
        };
      }

      const xNext = x - fx / dfx;
      if (!Number.isFinite(xNext) || Math.abs(xNext) > 1e12) {
        return {
          method: 'newton-raphson',
          converged: false,
          error: `Iteration diverged from x₀ = ${x0Init}. Choose an initial guess closer to the root or switch to Bisection.`,
          iterations,
          initialParams: { x0: x0Init }
        };
      }

      const fxNext = f(xNext);
      const { absError, relError, relErrorPercent } = computeErrors(xNext, x);

      iterations.push({
        iter,
        x,
        fx,
        dfx,
        xNext,
        fxNext,
        absError,
        relErrorPercent
      });

      x = xNext;

      if (
        Number.isFinite(fxNext) &&
        (Math.abs(fxNext) <= Math.min(tol, 1e-12) ||
          (relError <= tol && Math.abs(fxNext) <= Math.max(tol * 100, 1e-4)))
      ) {
        converged = true;
        break;
      }
    }

    const finalFx = f(x);
    return {
      method: 'newton-raphson',
      converged,
      root: x,
      fx: finalFx,
      iterations,
      initialParams: { x0: x0Init },
      message: converged
        ? `Converged in ${iterations.length} iteration${iterations.length === 1 ? '' : 's'}.`
        : `Did not converge within ${maxIter} iterations (last x ≈ ${x.toPrecision(7)}). Try another x₀.`
    };
  }

  /**
   * 4. Secant Method
   */
  function secant(f, x0Init, x1Init, tol = 1e-6, maxIter = 100) {
    let xPrev = Number(x0Init);
    let xCurr = Number(x1Init);

    if (!Number.isFinite(xPrev) || !Number.isFinite(xCurr) || xPrev === xCurr) {
      return {
        method: 'secant',
        converged: false,
        error: 'Please enter two distinct finite initial guesses x₀ and x₁.',
        iterations: []
      };
    }

    let fPrev = f(xPrev);
    let fCurr = f(xCurr);

    if (!Number.isFinite(fPrev) || !Number.isFinite(fCurr)) {
      return {
        method: 'secant',
        converged: false,
        error: `f(x) is undefined at initial guess(es) x₀ = ${xPrev}, x₁ = ${xCurr}.`,
        iterations: [],
        initialParams: { x0: x0Init, x1: x1Init }
      };
    }

    const iterations = [];
    let converged = false;

    for (let iter = 1; iter <= maxIter; iter++) {
      if (Math.abs(fCurr) <= 1e-13) {
        iterations.push({
          iter,
          xPrev,
          xCurr,
          fxPrev: fPrev,
          fxCurr: fCurr,
          xNext: xCurr,
          fxNext: fCurr,
          absError: 0,
          relErrorPercent: 0
        });
        converged = true;
        break;
      }

      const denom = fCurr - fPrev;
      if (Math.abs(denom) < 1e-15) {
        return {
          method: 'secant',
          converged: false,
          error: `Secant slope became zero (f(${xCurr.toPrecision(5)}) ≈ f(${xPrev.toPrecision(5)})) at iteration ${iter}. Try different guesses x₀, x₁.`,
          iterations,
          initialParams: { x0: x0Init, x1: x1Init }
        };
      }

      const xNext = xCurr - (fCurr * (xCurr - xPrev)) / denom;
      if (!Number.isFinite(xNext) || Math.abs(xNext) > 1e12) {
        return {
          method: 'secant',
          converged: false,
          error: `Secant method diverged from x₀ = ${x0Init}, x₁ = ${x1Init}. Try closer initial guesses.`,
          iterations,
          initialParams: { x0: x0Init, x1: x1Init }
        };
      }

      const fxNext = f(xNext);
      if (!Number.isFinite(fxNext)) {
        return {
          method: 'secant',
          converged: false,
          error: `f(x) became undefined at x = ${xNext.toPrecision(6)} (iteration ${iter}).`,
          iterations,
          initialParams: { x0: x0Init, x1: x1Init }
        };
      }

      const { absError, relError, relErrorPercent } = computeErrors(xNext, xCurr);

      iterations.push({
        iter,
        xPrev,
        xCurr,
        fxPrev: fPrev,
        fxCurr: fCurr,
        xNext,
        fxNext,
        absError,
        relErrorPercent
      });

      xPrev = xCurr;
      fPrev = fCurr;
      xCurr = xNext;
      fCurr = fxNext;

      if (
        Math.abs(fxNext) <= Math.min(tol, 1e-12) ||
        (relError <= tol && Math.abs(fxNext) <= Math.max(tol * 100, 1e-4))
      ) {
        converged = true;
        break;
      }
    }

    return {
      method: 'secant',
      converged,
      root: xCurr,
      fx: fCurr,
      iterations,
      initialParams: { x0: x0Init, x1: x1Init },
      message: converged
        ? `Converged in ${iterations.length} iteration${iterations.length === 1 ? '' : 's'}.`
        : `Did not converge within ${maxIter} iterations (last x ≈ ${xCurr.toPrecision(7)}).`
    };
  }

  /**
   * Internal safeguarded refinement for auto-root discovery (combines bisection accuracy
   * with pole rejection).
   */
  function refineBracket(f, a, b) {
    let lo = a;
    let hi = b;
    let flo = f(lo);
    let fhi = f(hi);
    if (!Number.isFinite(flo) || !Number.isFinite(fhi)) return null;
    if (Math.abs(flo) <= 1e-12) return { root: lo, fx: flo, a, b, isTangent: false };
    if (Math.abs(fhi) <= 1e-12) return { root: hi, fx: fhi, a, b, isTangent: false };
    if (flo * fhi > 0) return null;

    let mid = (lo + hi) / 2;
    let fmid = f(mid);

    for (let i = 0; i < 65; i++) {
      mid = (lo + hi) / 2;
      fmid = f(mid);
      if (!Number.isFinite(fmid)) return null;
      if (Math.abs(fmid) <= 1e-13 || Math.abs(hi - lo) <= 1e-13 * (1 + Math.abs(mid))) {
        break;
      }
      if (flo * fmid < 0) {
        hi = mid;
        fhi = fmid;
      } else {
        lo = mid;
        flo = fmid;
      }
    }

    // Reject vertical asymptotes (e.g., 1/(x - 2) or tan(x)) where |f(mid)| blows up
    const eps = Math.max(1e-7, Math.abs(mid) * 1e-7);
    const fLeft = f(mid - eps);
    const fRight = f(mid + eps);
    const maxNeighbor = Math.max(Math.abs(fLeft || 0), Math.abs(fRight || 0));
    if (!Number.isFinite(fmid) || Math.abs(fmid) > 1e-3 || (maxNeighbor > 1e4 && Math.abs(fmid) > 1e-5)) {
      return null;
    }

    return { root: mid, fx: fmid, a, b, isTangent: false };
  }

  /**
   * Checks a local minimum of |f(x)| inside [a, b] to detect even-multiplicity (tangent) roots
   * such as (x - 2)^2 = 0 or x^4 = 0.
   */
  function refineTangentRoot(f, a, b) {
    const phi = (Math.sqrt(5) - 1) / 2;
    let lo = a;
    let hi = b;
    let c = hi - phi * (hi - lo);
    let d = lo + phi * (hi - lo);
    let fc = Math.abs(f(c));
    let fd = Math.abs(f(d));

    for (let i = 0; i < 60; i++) {
      if (!Number.isFinite(fc) || !Number.isFinite(fd)) return null;
      if (fc < fd) {
        hi = d;
        d = c;
        fd = fc;
        c = hi - phi * (hi - lo);
        fc = Math.abs(f(c));
      } else {
        lo = c;
        c = d;
        fc = fd;
        d = lo + phi * (hi - lo);
        fd = Math.abs(f(d));
      }
      if (Math.abs(hi - lo) <= 1e-11 * (1 + Math.abs(lo))) break;
    }

    const xBest = (lo + hi) / 2;
    const fxBest = f(xBest);
    if (Number.isFinite(fxBest) && Math.abs(fxBest) < 1e-7) {
      return { root: xBest, fx: fxBest, a, b, isTangent: true };
    }
    return null;
  }

  /**
   * Generates a multi-scale grid of sample points for automatic root detection.
   */
  function buildScanGrid() {
    const pts = [];
    const addRange = (start, end, step) => {
      for (let x = start; x <= end + step * 0.25; x += step) {
        pts.push(Number(x.toFixed(6)));
      }
    };

    // High resolution near origin, wider further out
    addRange(-2, 2, 0.025);
    addRange(-15, -2, 0.1);
    addRange(2, 15, 0.1);
    addRange(-80, -15, 0.5);
    addRange(15, 80, 0.5);
    addRange(-500, -80, 2.5);
    addRange(80, 500, 2.5);

    // Log-spaced out to ±10,000 for large-scale engineering roots
    for (let mag = 500; mag <= 10000; mag *= 1.15) {
      pts.push(-mag);
      pts.push(mag);
    }

    // Small positive points near 0+ for ln(x), sqrt(x), etc.
    for (let exp = -6; exp <= -1; exp += 0.25) {
      pts.push(Math.pow(10, exp));
      pts.push(-Math.pow(10, exp));
    }

    pts.sort((u, v) => u - v);
    const unique = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      if (pts[i] - unique[unique.length - 1] > 1e-9) {
        unique.push(pts[i]);
      }
    }
    return unique;
  }

  const SCAN_GRID = buildScanGrid();

  /**
   * Automatically discovers real roots of a parsed equation across a wide multi-scale range.
   */
  function discoverRoots(parsedEq, maxRoots = 12) {
    const { f, classification } = parsedEq;

    if (classification.category === 'constant') {
      const val = classification.constantValue;
      if (Math.abs(val) < 1e-12) {
        return {
          status: 'identity',
          roots: [],
          message: 'This equation is an identity (0 = 0): every real number x is a solution.'
        };
      }
      return {
        status: 'contradiction',
        roots: [],
        message: `No solution exists: the equation simplifies to ${Number(val.toPrecision(6))} = 0, which is never true.`
      };
    }

    if (classification.category === 'linear') {
      const r = classification.exactRoot;
      const span = Math.max(2, Math.min(10, Math.ceil(Math.abs(r) * 0.25) + 2));
      return {
        status: 'found',
        roots: [
          {
            root: r,
            fx: f(r),
            a: r - span,
            b: r + span,
            isTangent: false
          }
        ],
        truncated: false
      };
    }

    const candidates = [];
    const vals = new Array(SCAN_GRID.length);
    for (let i = 0; i < SCAN_GRID.length; i++) {
      vals[i] = f(SCAN_GRID[i]);
    }

    for (let i = 0; i < SCAN_GRID.length; i++) {
      const x = SCAN_GRID[i];
      const fx = vals[i];
      if (!Number.isFinite(fx)) continue;

      // 1. Direct near-zero hit
      if (Math.abs(fx) < 1e-11) {
        const leftIdx = Math.max(0, i - 1);
        const rightIdx = Math.min(SCAN_GRID.length - 1, i + 1);
        const fl = vals[leftIdx];
        const fr = vals[rightIdx];
        const crosses = Number.isFinite(fl) && Number.isFinite(fr) && fl * fr < 0;
        candidates.push({
          root: x,
          fx,
          a: SCAN_GRID[leftIdx],
          b: SCAN_GRID[rightIdx],
          isTangent: !crosses
        });
      }

      // 2. Sign change bracket
      if (i + 1 < SCAN_GRID.length) {
        const xNext = SCAN_GRID[i + 1];
        const fNext = vals[i + 1];
        if (Number.isFinite(fNext) && fx * fNext < 0) {
          const found = refineBracket(f, x, xNext);
          if (found) candidates.push(found);
        }
      }

      // 3. Local minimum of |f(x)| (catches tangent / even-multiplicity roots like (x-2)^2 = 0)
      if (i > 0 && i + 1 < SCAN_GRID.length) {
        const fPrev = vals[i - 1];
        const fNext = vals[i + 1];
        if (
          Number.isFinite(fPrev) &&
          Number.isFinite(fNext) &&
          Math.abs(fx) < 0.35 &&
          Math.abs(fx) <= Math.abs(fPrev) &&
          Math.abs(fx) <= Math.abs(fNext) &&
          fx * fPrev >= 0 &&
          fx * fNext >= 0
        ) {
          const found = refineTangentRoot(f, SCAN_GRID[i - 1], SCAN_GRID[i + 1]);
          if (found) candidates.push(found);
        }
      }
    }

    // Deduplicate nearby roots
    candidates.sort((u, v) => u.root - v.root);
    const deduped = [];
    for (const cand of candidates) {
      const last = deduped[deduped.length - 1];
      const tolMerge = 1e-4 * (1 + Math.abs(cand.root));
      if (last && Math.abs(cand.root - last.root) <= tolMerge) {
        if (Math.abs(cand.fx) < Math.abs(last.fx)) {
          // Preserve crossing flag if either saw a sign change
          cand.isTangent = cand.isTangent && last.isTangent;
          deduped[deduped.length - 1] = cand;
        }
      } else {
        deduped.push(cand);
      }
    }

    if (deduped.length === 0) {
      return {
        status: 'none',
        roots: [],
        message:
          'No real roots were detected in the search range. The curve may not cross the x-axis (complex roots only), or try specifying a manual initial guess / bracket.'
      };
    }

    // If many roots (e.g., periodic trig function), prioritize those closest to x = 0
    let truncated = false;
    let selected = deduped;
    if (deduped.length > maxRoots) {
      truncated = true;
      selected = [...deduped]
        .sort((u, v) => Math.abs(u.root) - Math.abs(v.root))
        .slice(0, maxRoots)
        .sort((u, v) => u.root - v.root);
    }

    return {
      status: 'found',
      roots: selected,
      totalFound: deduped.length,
      truncated
    };
  }

  /**
   * Builds a clean, educational initial bracket [a, b] or guess(es) isolated around a target root
   * so that the chosen numerical method runs cleanly and demonstrates convergence.
   */
  function buildCleanStartForRoot(f, df, target, allRoots) {
    const r = target.root;

    // Distance to nearest other root so our starting bracket/guess stays in this root's basin
    let minGap = Infinity;
    for (const other of allRoots) {
      if (Math.abs(other.root - r) > 1e-4) {
        minGap = Math.min(minGap, Math.abs(other.root - r));
      }
    }
    const maxHalf = Number.isFinite(minGap) ? Math.min(minGap * 0.42, 4) : Math.max(1.5, Math.min(5, Math.abs(r) * 0.25 + 1.5));

    // Try nice human-readable bracket around r first, falling back to tight bracket
    const roundNice = (v) => Number(v.toFixed(2));
    let bracketA = target.a;
    let bracketB = target.b;

    if (!target.isTangent) {
      const radii = [
        Math.min(1.5, maxHalf),
        Math.min(0.75, maxHalf),
        Math.min(0.35, maxHalf),
        Math.min(0.15, maxHalf),
        Math.abs(target.b - target.a) / 2
      ];
      for (const rad of radii) {
        if (rad <= 0) continue;
        // Slightly asymmetric offset so midpoint isn't accidentally the exact root on step 1
        const ca = roundNice(r - rad * 0.85);
        const cb = roundNice(r + rad * 1.15);
        if (ca < r && cb > r) {
          const fa = f(ca);
          const fb = f(cb);
          if (Number.isFinite(fa) && Number.isFinite(fb) && fa * fb < 0) {
            bracketA = ca;
            bracketB = cb;
            break;
          }
        }
      }
    }

    // Choose a clean initial guess x0 for Newton-Raphson that converges to r
    const candidateX0s = [
      roundNice(r + Math.min(0.8, maxHalf * 0.7)),
      roundNice(r - Math.min(0.8, maxHalf * 0.7)),
      roundNice(r + Math.min(0.35, maxHalf * 0.4)),
      roundNice(r - Math.min(0.35, maxHalf * 0.4)),
      roundNice(r + 0.1),
      roundNice(r - 0.1),
      r + (target.b - r) * 0.4,
      r - (r - target.a) * 0.4,
      r + (target.b - r) * 0.1,
      r - (r - target.a) * 0.1
    ];
    let x0 = candidateX0s[0];
    for (const cand of candidateX0s) {
      if (!Number.isFinite(cand) || Math.abs(cand - r) < 1e-12) continue;
      const fc = f(cand);
      const dfc = df(cand);
      if (Number.isFinite(fc) && Number.isFinite(dfc) && Math.abs(dfc) > 1e-8) {
        const trial = newtonRaphson(f, df, cand, 1e-6, 40);
        if (trial.converged && Math.abs(trial.root - r) < 1e-3 * (1 + Math.abs(r))) {
          x0 = cand;
          break;
        }
      }
    }

    // Choose x0, x1 for Secant
    const secOffset = Math.min(0.4, maxHalf * 0.35);
    let sx0 = roundNice(r - secOffset * 1.2);
    let sx1 = roundNice(r + secOffset * 0.8);
    if (!Number.isFinite(f(sx0)) || !Number.isFinite(f(sx1)) || sx0 === sx1) {
      sx0 = target.a;
      sx1 = target.b;
    }

    return { a: bracketA, b: bracketB, x0, sx0, sx1 };
  }

  /**
   * High-level solver entry point supporting both Auto mode and Manual parameters mode.
   */
  function solveEquation(parsedEq, options = {}) {
    const method = options.method || 'newton-raphson';
    const mode = options.mode || 'auto'; // 'auto' | 'manual'
    const tol = Number(options.tol) > 0 ? Number(options.tol) : 1e-6;
    const maxIter = Math.max(1, Math.min(500, parseInt(options.maxIter, 10) || 100));
    const { f, df, classification } = parsedEq;

    // Special constant equations always handled immediately
    if (classification.category === 'constant') {
      const disc = discoverRoots(parsedEq);
      return {
        status: disc.status,
        method,
        mode,
        solutions: [],
        message: disc.message
      };
    }

    if (mode === 'manual') {
      let result;
      if (method === 'bisection') {
        result = bisection(f, options.a, options.b, tol, maxIter);
      } else if (method === 'false-position') {
        result = falsePosition(f, options.a, options.b, tol, maxIter);
      } else if (method === 'secant') {
        result = secant(f, options.x0, options.x1, tol, maxIter);
      } else {
        result = newtonRaphson(f, df, options.x0, tol, maxIter);
      }

      if (result.error && !result.converged) {
        return {
          status: 'error',
          method,
          mode,
          error: result.error,
          solutions: result.iterations.length > 0 ? [result] : [],
          message: result.error
        };
      }

      return {
        status: result.converged ? 'solved' : 'partial',
        method,
        mode,
        solutions: [result],
        message: result.message
      };
    }

    // AUTO MODE: discover all real roots, then run the user's selected method on each root
    const discovery = discoverRoots(parsedEq, 12);
    if (discovery.status !== 'found') {
      return {
        status: discovery.status,
        method,
        mode,
        solutions: [],
        message: discovery.message
      };
    }

    const solutions = discovery.roots.map((target) => {
      const start = buildCleanStartForRoot(f, df, target, discovery.roots);
      let sol;
      let fallbackNote = null;

      if (method === 'bisection' || method === 'false-position') {
        if (target.isTangent) {
          // Tangent root has no sign change; solve via Newton-Raphson and explain clearly
          sol = newtonRaphson(f, df, start.x0, tol, maxIter);
          fallbackNote = `${METHOD_INFO[method].shortName} requires a sign change f(a)·f(b) < 0, but x ≈ ${target.root.toPrecision(5)} is a tangent (even-multiplicity) root where the curve touches the x-axis without crossing. Automatically solved with Newton-Raphson instead.`;
        } else {
          sol =
            method === 'bisection'
              ? bisection(f, start.a, start.b, tol, maxIter)
              : falsePosition(f, start.a, start.b, tol, maxIter);
        }
      } else if (method === 'secant') {
        sol = secant(f, start.sx0, start.sx1, tol, maxIter);
        if (!sol.converged || Math.abs(sol.root - target.root) > 1e-2 * (1 + Math.abs(target.root))) {
          sol = secant(f, target.a, target.b, tol, maxIter);
        }
      } else {
        sol = newtonRaphson(f, df, start.x0, tol, maxIter);
        if (!sol.converged || Math.abs(sol.root - target.root) > 1e-2 * (1 + Math.abs(target.root))) {
          // Safeguard fallback for difficult derivatives (e.g. vertical tangent like cbrt(x))
          if (!target.isTangent) {
            sol = bisection(f, start.a, start.b, tol, maxIter);
            fallbackNote =
              'Newton-Raphson encountered a difficult derivative near this root; automatically safeguarded with Bisection.';
          }
        }
      }

      if (fallbackNote) {
        sol.fallbackNote = fallbackNote;
      }
      sol.isTangent = target.isTangent;
      return sol;
    });

    // Deduplicate solutions that may have converged to the same root
    const uniqueSolutions = [];
    for (const s of solutions) {
      if (!Number.isFinite(s.root)) continue;
      const dup = uniqueSolutions.find(
        (u) => Math.abs(u.root - s.root) <= 1e-4 * (1 + Math.abs(s.root))
      );
      if (!dup) uniqueSolutions.push(s);
    }

    uniqueSolutions.sort((a, b) => a.root - b.root);

    let summaryMsg =
      uniqueSolutions.length === 1
        ? `Found 1 real root using ${METHOD_INFO[method].name}.`
        : `Found ${uniqueSolutions.length} real roots using ${METHOD_INFO[method].name}.`;
    if (discovery.truncated) {
      summaryMsg += ` Showing the ${uniqueSolutions.length} roots closest to x = 0 (equation has additional roots further out).`;
    }

    return {
      status: 'solved',
      method,
      mode,
      solutions: uniqueSolutions,
      truncated: discovery.truncated,
      message: summaryMsg
    };
  }

  return {
    METHOD_INFO,
    bisection,
    falsePosition,
    newtonRaphson,
    secant,
    discoverRoots,
    solveEquation
  };
});
