# CE351 — Linear & Nonlinear Equation Solver

**Cebu Institute of Technology – University**  
**CE351 – Numerical Solutions for CE · Final Project**

A clean, modern, and educational website that solves linear and nonlinear equations in `x` using the **Newton-Raphson Method** and **Bisection Method**.

## Features Aligned with Project Guidelines
1. **Equation Input**: Clean equation bar with a clickable math symbol toolbar (`x²`, `x³`, `√`, `sin`, `cos`, `e^x`, `ln`, `π`), live standard-form preview, and quick linear & nonlinear examples.
2. **Numerical Solution**: Supports **Newton-Raphson** ($x_{n+1} = x_n - f(x_n)/f'(x_n)$) and **Bisection** ($c = (a + b)/2$), with automatic root detection plus optional custom initial guess/bracket and tolerance settings.
3. **Solution Display**: Clearly highlights the computed root(s) with $f(x) \approx 0$ verification, an interactive hoverable function plot of $y = f(x)$, a step-by-step iteration table, a short "How It Works" guide, and a Light/Dark theme switch.

## Files
- `index.html` — Page layout and semantic structure
- `styles.css` — Modern responsive Light & Dark theme styling
- `mathParser.js` — Safe mathematical expression parser and symbolic differentiator
- `numericalMethods.js` — Newton-Raphson and Bisection numerical solvers
- `graph.js` — Theme-aware HTML5 Canvas function plotter
- `app.js` — UI controller, symbol keypad, and results renderer
