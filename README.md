# CE351 — Linear & Nonlinear Equation Solver

**Cebu Institute of Technology – University**  
**CE351 – Numerical Solutions for CE · Final Project**

A simple, functional, and educational website that solves linear and nonlinear equations in `x` using the **Newton-Raphson Method**.

## How It Meets the Project Requirements
1. **Equation Input**: Accepts any linear or nonlinear equation in `x` (such as `2x + 5 = 11`, `x^2 - 5x + 6 = 0`, `x^3 - 4x - 9 = 0`, or `cos(x) = x`).
2. **Numerical Solution**: Automatically rewrites `LHS = RHS` into $f(x) = 0$, computes the derivative $f'(x)$, and applies the **Newton-Raphson Method**:
   $$x_{n+1} = x_n - \frac{f(x_n)}{f'(x_n)}$$
3. **Solution Display**: Clearly displays the approximate root(s) of `x`, verifies $f(x) \approx 0$, and shows the step-by-step iteration table along with a short explanation of how the method works.

## Files
- `index.html` — Page layout (input, solution display, iteration steps, and method guide)
- `styles.css` — Clean, responsive styling
- `mathParser.js` — Safe mathematical expression parser and symbolic differentiator
- `numericalMethods.js` — Newton-Raphson solver with automatic root detection
- `app.js` — Connects the form, solver, and results table
