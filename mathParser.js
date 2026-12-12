/**
 * CE351 Numerical Solutions for CE — Mathematical Expression Parser & Symbolic Differentiator
 * Safe recursive-descent parser (no eval / Function) supporting linear & nonlinear equations in x.
 */
(function (root, factory) {
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = factory();
  } else {
    root.CE351 = root.CE351 || {};
    root.CE351.MathParser = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CONSTANTS = {
    pi: Math.PI,
    e: Math.E
  };

  const FUNCTIONS = {
    sin: (v) => Math.sin(v),
    cos: (v) => Math.cos(v),
    tan: (v) => Math.tan(v),
    csc: (v) => 1 / Math.sin(v),
    sec: (v) => 1 / Math.cos(v),
    cot: (v) => 1 / Math.tan(v),
    asin: (v) => Math.asin(v),
    acos: (v) => Math.acos(v),
    atan: (v) => Math.atan(v),
    sinh: (v) => Math.sinh(v),
    cosh: (v) => Math.cosh(v),
    tanh: (v) => Math.tanh(v),
    ln: (v) => Math.log(v),
    log: (v) => Math.log10(v),
    log10: (v) => Math.log10(v),
    log2: (v) => Math.log2(v),
    exp: (v) => Math.exp(v),
    sqrt: (v) => Math.sqrt(v),
    cbrt: (v) => Math.cbrt(v),
    abs: (v) => Math.abs(v)
  };

  /**
   * Normalizes unicode math characters and superscripts into standard ASCII operators.
   */
  function normalizeText(raw) {
    if (typeof raw !== 'string') {
      throw new Error('Please enter an equation in terms of x.');
    }
    let text = raw.trim();
    if (!text) {
      throw new Error('Equation input cannot be empty. Try something like x^3 - 4x - 9 = 0.');
    }

    text = text
      .replace(/[−–—]/g, '-')
      .replace(/[×·]/g, '*')
      .replace(/÷/g, '/')
      .replace(/π/g, 'pi')
      .replace(/√\s*\(/g, 'sqrt(')
      .replace(/√\s*([a-zA-Z0-9_.]+)/g, 'sqrt($1)')
      .replace(/\*\*/g, '^')
      .replace(/²/g, '^2')
      .replace(/³/g, '^3')
      .replace(/⁴/g, '^4')
      .replace(/⁵/g, '^5')
      .replace(/⁶/g, '^6');

    return text;
  }

  /**
   * Tokenizes an ASCII math expression and inserts implicit multiplication tokens.
   */
  function tokenize(expr) {
    const rawTokens = [];
    let i = 0;
    const n = expr.length;

    while (i < n) {
      const ch = expr[i];

      if (/\s/.test(ch)) {
        i++;
        continue;
      }

      // Number (supports integer, decimal, and scientific notation like 1e-5 or 2.5E+3)
      if (/[0-9.]/.test(ch)) {
        let start = i;
        let hasDot = false;
        while (i < n && /[0-9.]/.test(expr[i])) {
          if (expr[i] === '.') {
            if (hasDot) {
              throw new Error(`Invalid number format near "${expr.slice(start, i + 1)}".`);
            }
            hasDot = true;
          }
          i++;
        }
        // Scientific notation check: 1e-4, 2.5e3 (do NOT consume 'e' if followed by ^ or x like 2e^x)
        if (
          i < n &&
          (expr[i] === 'e' || expr[i] === 'E') &&
          i + 1 < n &&
          (/[0-9]/.test(expr[i + 1]) ||
            ((expr[i + 1] === '+' || expr[i + 1] === '-') &&
              i + 2 < n &&
              /[0-9]/.test(expr[i + 2])))
        ) {
          i++; // consume e/E
          if (expr[i] === '+' || expr[i] === '-') i++;
          while (i < n && /[0-9]/.test(expr[i])) i++;
        }
        const numStr = expr.slice(start, i);
        if (numStr === '.') {
          throw new Error('Unexpected standalone decimal point ".".');
        }
        rawTokens.push({ type: 'NUMBER', value: parseFloat(numStr), raw: numStr });
        continue;
      }

      // Identifier (variable, constant, or function)
      if (/[a-zA-Z]/.test(ch)) {
        let start = i;
        while (i < n && /[a-zA-Z0-9_]/.test(expr[i])) {
          i++;
        }
        const rawIdent = expr.slice(start, i);
        const ident = rawIdent.toLowerCase();

        if (ident === 'x') {
          rawTokens.push({ type: 'VAR', value: 'x', raw: rawIdent });
        } else if (Object.prototype.hasOwnProperty.call(CONSTANTS, ident)) {
          rawTokens.push({ type: 'CONST', value: ident, raw: rawIdent });
        } else if (Object.prototype.hasOwnProperty.call(FUNCTIONS, ident)) {
          rawTokens.push({ type: 'FUNC', value: ident, raw: rawIdent });
        } else {
          // Helpful hints for common mistakes like "sinx", "cosx", "lnx", "ex"
          const knownFunc = Object.keys(FUNCTIONS).find(
            (fn) => ident.startsWith(fn) && ident.slice(fn.length) === 'x'
          );
          if (knownFunc) {
            throw new Error(
              `Unknown symbol "${rawIdent}". Did you mean "${knownFunc}(x)"?`
            );
          }
          if (ident.length === 1) {
            throw new Error(
              `Unknown variable "${rawIdent}". Please use "x" as the equation variable.`
            );
          }
          throw new Error(
            `Unknown function or symbol "${rawIdent}". Supported functions: sin, cos, tan, exp, ln, log, sqrt, cbrt, abs.`
          );
        }
        continue;
      }

      if ('+-*/^'.includes(ch)) {
        rawTokens.push({ type: 'OP', value: ch, raw: ch });
        i++;
        continue;
      }

      if (ch === '(' || ch === '[') {
        rawTokens.push({ type: 'LPAREN', value: '(', raw: ch });
        i++;
        continue;
      }

      if (ch === ')' || ch === ']') {
        rawTokens.push({ type: 'RPAREN', value: ')', raw: ch });
        i++;
        continue;
      }

      throw new Error(`Unexpected character "${ch}" in equation.`);
    }

    // Insert implicit multiplication where mathematically standard
    const tokens = [];
    for (let k = 0; k < rawTokens.length; k++) {
      const curr = rawTokens[k];
      if (tokens.length > 0) {
        const prev = tokens[tokens.length - 1];
        const prevIsValue =
          prev.type === 'NUMBER' ||
          prev.type === 'VAR' ||
          prev.type === 'CONST' ||
          prev.type === 'RPAREN';
        const currStartsValue =
          curr.type === 'VAR' ||
          curr.type === 'CONST' ||
          curr.type === 'FUNC' ||
          curr.type === 'LPAREN';
        const currIsNumberAfterNonNum =
          curr.type === 'NUMBER' &&
          (prev.type === 'VAR' || prev.type === 'CONST' || prev.type === 'RPAREN');

        if ((prevIsValue && currStartsValue) || currIsNumberAfterNonNum) {
          tokens.push({ type: 'OP', value: '*', raw: '*', implicit: true });
        }
      }
      tokens.push(curr);
    }

    return tokens;
  }

  /**
   * Recursive descent parser producing an Abstract Syntax Tree (AST).
   * Grammar:
   *   expr    := term (('+' | '-') term)*
   *   term    := unary (('*' | '/') unary)*
   *   unary   := ('+' | '-') unary | power
   *   power   := primary ('^' unary)?
   *   primary := NUMBER | CONST | VAR | FUNC '(' expr ')' | '(' expr ')'
   */
  function parseTokens(tokens) {
    if (tokens.length === 0) {
      throw new Error('Expression side cannot be empty.');
    }
    let pos = 0;

    function peek() {
      return tokens[pos] || null;
    }

    function consume() {
      return tokens[pos++];
    }

    function parseExpr() {
      let left = parseTerm();
      while (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const right = parseTerm();
        left = { type: 'binary', op, left, right };
      }
      return left;
    }

    function parseTerm() {
      let left = parseUnary();
      while (peek() && peek().type === 'OP' && (peek().value === '*' || peek().value === '/')) {
        const op = consume().value;
        const right = parseUnary();
        left = { type: 'binary', op, left, right };
      }
      return left;
    }

    function parseUnary() {
      if (peek() && peek().type === 'OP' && (peek().value === '+' || peek().value === '-')) {
        const op = consume().value;
        const arg = parseUnary();
        return op === '+' ? arg : { type: 'unary', op: '-', arg };
      }
      return parsePower();
    }

    function parsePower() {
      let base = parsePrimary();
      if (peek() && peek().type === 'OP' && peek().value === '^') {
        consume();
        const exponent = parseUnary();
        return { type: 'binary', op: '^', left: base, right: exponent };
      }
      return base;
    }

    function parsePrimary() {
      const tok = peek();
      if (!tok) {
        throw new Error('Unexpected end of expression. Check for a trailing operator.');
      }

      if (tok.type === 'NUMBER') {
        consume();
        return { type: 'number', value: tok.value };
      }

      if (tok.type === 'CONST') {
        consume();
        return { type: 'const', name: tok.value, value: CONSTANTS[tok.value] };
      }

      if (tok.type === 'VAR') {
        consume();
        return { type: 'var', name: 'x' };
      }

      if (tok.type === 'FUNC') {
        const fnTok = consume();
        if (!peek() || peek().type !== 'LPAREN') {
          throw new Error(
            `Function "${fnTok.value}" must be followed by parentheses, e.g., ${fnTok.value}(x).`
          );
        }
        consume(); // '('
        if (peek() && peek().type === 'RPAREN') {
          throw new Error(`Function "${fnTok.value}()" is missing an argument.`);
        }
        const arg = parseExpr();
        if (!peek() || peek().type !== 'RPAREN') {
          throw new Error(`Missing closing parenthesis ")" for ${fnTok.value}(...).`);
        }
        consume(); // ')'
        return { type: 'func', name: fnTok.value, arg };
      }

      if (tok.type === 'LPAREN') {
        consume(); // '('
        if (peek() && peek().type === 'RPAREN') {
          throw new Error('Empty parentheses "()" are not allowed.');
        }
        const inner = parseExpr();
        if (!peek() || peek().type !== 'RPAREN') {
          throw new Error('Mismatched parentheses: missing closing ")".');
        }
        consume(); // ')'
        return inner;
      }

      throw new Error(`Unexpected token "${tok.raw}".`);
    }

    const ast = parseExpr();
    if (pos < tokens.length) {
      throw new Error(`Unexpected token "${tokens[pos].raw}". Check parentheses and operators.`);
    }
    return ast;
  }

  /**
   * Evaluates an AST node at numeric value x.
   */
  function evaluateAst(node, x) {
    switch (node.type) {
      case 'number':
        return node.value;
      case 'const':
        return node.value;
      case 'var':
        return x;
      case 'unary':
        return -evaluateAst(node.arg, x);
      case 'binary': {
        const l = evaluateAst(node.left, x);
        const r = evaluateAst(node.right, x);
        switch (node.op) {
          case '+':
            return l + r;
          case '-':
            return l - r;
          case '*':
            return l * r;
          case '/':
            return l / r;
          case '^':
            return Math.pow(l, r);
          default:
            return NaN;
        }
      }
      case 'func': {
        const v = evaluateAst(node.arg, x);
        return FUNCTIONS[node.name](v);
      }
      default:
        return NaN;
    }
  }

  // AST constructors for clean symbolic differentiation
  const num = (v) => ({ type: 'number', value: v });
  const bin = (op, left, right) => ({ type: 'binary', op, left, right });
  const neg = (arg) => ({ type: 'unary', op: '-', arg });
  const fnNode = (name, arg) => ({ type: 'func', name, arg });

  function dependsOnX(node) {
    if (!node) return false;
    switch (node.type) {
      case 'var':
        return true;
      case 'number':
      case 'const':
        return false;
      case 'unary':
      case 'func':
        return dependsOnX(node.arg);
      case 'binary':
        return dependsOnX(node.left) || dependsOnX(node.right);
      default:
        return false;
    }
  }

  /**
   * Computes exact symbolic derivative d/dx(node).
   */
  function differentiateAst(node) {
    switch (node.type) {
      case 'number':
      case 'const':
        return num(0);
      case 'var':
        return num(1);
      case 'unary':
        return neg(differentiateAst(node.arg));
      case 'binary': {
        const u = node.left;
        const v = node.right;
        const du = differentiateAst(u);
        const dv = differentiateAst(v);

        switch (node.op) {
          case '+':
            return bin('+', du, dv);
          case '-':
            return bin('-', du, dv);
          case '*':
            return bin('+', bin('*', du, v), bin('*', u, dv));
          case '/':
            return bin(
              '/',
              bin('-', bin('*', du, v), bin('*', u, dv)),
              bin('^', v, num(2))
            );
          case '^': {
            const uDep = dependsOnX(u);
            const vDep = dependsOnX(v);
            if (!uDep && !vDep) return num(0);
            if (uDep && !vDep) {
              // Power rule: v * u^(v-1) * du
              return bin('*', bin('*', v, bin('^', u, bin('-', v, num(1)))), du);
            }
            if (!uDep && vDep) {
              // Exponential rule: u^v * ln(u) * dv
              if (u.type === 'const' && u.name === 'e') {
                return bin('*', node, dv);
              }
              return bin('*', bin('*', node, fnNode('ln', u)), dv);
            }
            // General u^v: u^v * (dv * ln(u) + v * du / u)
            return bin(
              '*',
              node,
              bin('+', bin('*', dv, fnNode('ln', u)), bin('/', bin('*', v, du), u))
            );
          }
          default:
            return num(NaN);
        }
      }
      case 'func': {
        const u = node.arg;
        const du = differentiateAst(u);
        let outer;
        switch (node.name) {
          case 'sin':
            outer = fnNode('cos', u);
            break;
          case 'cos':
            outer = neg(fnNode('sin', u));
            break;
          case 'tan':
            outer = bin('/', num(1), bin('^', fnNode('cos', u), num(2)));
            break;
          case 'csc':
            outer = neg(bin('*', fnNode('csc', u), fnNode('cot', u)));
            break;
          case 'sec':
            outer = bin('*', fnNode('sec', u), fnNode('tan', u));
            break;
          case 'cot':
            outer = neg(bin('/', num(1), bin('^', fnNode('sin', u), num(2))));
            break;
          case 'asin':
            outer = bin('/', num(1), fnNode('sqrt', bin('-', num(1), bin('^', u, num(2)))));
            break;
          case 'acos':
            outer = neg(bin('/', num(1), fnNode('sqrt', bin('-', num(1), bin('^', u, num(2))))));
            break;
          case 'atan':
            outer = bin('/', num(1), bin('+', num(1), bin('^', u, num(2))));
            break;
          case 'sinh':
            outer = fnNode('cosh', u);
            break;
          case 'cosh':
            outer = fnNode('sinh', u);
            break;
          case 'tanh':
            outer = bin('/', num(1), bin('^', fnNode('cosh', u), num(2)));
            break;
          case 'ln':
            outer = bin('/', num(1), u);
            break;
          case 'log':
          case 'log10':
            outer = bin('/', num(1), bin('*', u, num(Math.LN10)));
            break;
          case 'log2':
            outer = bin('/', num(1), bin('*', u, num(Math.LN2)));
            break;
          case 'exp':
            outer = fnNode('exp', u);
            break;
          case 'sqrt':
            outer = bin('/', num(1), bin('*', num(2), fnNode('sqrt', u)));
            break;
          case 'cbrt':
            outer = bin('/', num(1), bin('*', num(3), bin('^', fnNode('cbrt', u), num(2))));
            break;
          case 'abs':
            outer = bin('/', u, fnNode('abs', u));
            break;
          default:
            return num(NaN);
        }
        return bin('*', outer, du);
      }
      default:
        return num(NaN);
    }
  }

  function isZero(n) {
    return n.type === 'number' && n.value === 0;
  }
  function isOne(n) {
    return n.type === 'number' && n.value === 1;
  }

  /**
   * Simplifies an AST algebraically for cleaner derivative display and faster evaluation.
   */
  function simplifyAst(node) {
    if (!node) return node;
    if (node.type === 'unary') {
      const arg = simplifyAst(node.arg);
      if (arg.type === 'number') return num(-arg.value);
      if (arg.type === 'unary' && arg.op === '-') return arg.arg;
      return { type: 'unary', op: '-', arg };
    }
    if (node.type === 'func') {
      const arg = simplifyAst(node.arg);
      return { type: 'func', name: node.name, arg };
    }
    if (node.type === 'binary') {
      const l = simplifyAst(node.left);
      const r = simplifyAst(node.right);

      if (l.type === 'number' && r.type === 'number') {
        const v = evaluateAst({ type: 'binary', op: node.op, left: l, right: r }, 0);
        if (Number.isFinite(v)) {
          return num(v);
        }
      }

      switch (node.op) {
        case '+':
          if (isZero(l)) return r;
          if (isZero(r)) return l;
          if (r.type === 'unary' && r.op === '-') return simplifyAst(bin('-', l, r.arg));
          if (r.type === 'number' && r.value < 0) return bin('-', l, num(-r.value));
          return bin('+', l, r);
        case '-':
          if (isZero(r)) return l;
          if (isZero(l)) return simplifyAst(neg(r));
          if (r.type === 'unary' && r.op === '-') return simplifyAst(bin('+', l, r.arg));
          if (r.type === 'number' && r.value < 0) return bin('+', l, num(-r.value));
          return bin('-', l, r);
        case '*':
          if (isZero(l) || isZero(r)) return num(0);
          if (isOne(l)) return r;
          if (isOne(r)) return l;
          if (l.type === 'number' && l.value === -1) return simplifyAst(neg(r));
          if (r.type === 'number' && r.value === -1) return simplifyAst(neg(l));
          // Fold (c1 * (c2 * expr)) or ((c1 * expr) * c2)
          if (l.type === 'number' && r.type === 'binary' && r.op === '*' && r.left.type === 'number') {
            return simplifyAst(bin('*', num(l.value * r.left.value), r.right));
          }
          if (r.type === 'number' && l.type === 'binary' && l.op === '*' && l.left.type === 'number') {
            return simplifyAst(bin('*', num(l.left.value * r.value), l.right));
          }
          if (r.type === 'number' && l.type !== 'number') {
            return bin('*', r, l);
          }
          return bin('*', l, r);
        case '/':
          if (isZero(l)) return num(0);
          if (isOne(r)) return l;
          return bin('/', l, r);
        case '^':
          if (isZero(r)) return num(1);
          if (isOne(r)) return l;
          if (isZero(l)) return num(0);
          if (isOne(l)) return num(1);
          return bin('^', l, r);
        default:
          return bin(node.op, l, r);
      }
    }
    return node;
  }

  /**
   * Formats an AST cleanly as a readable math string.
   */
  function formatAst(node, parentPrec = 0) {
    if (!node) return '';
    switch (node.type) {
      case 'number': {
        const v = node.value;
        if (Math.abs(v - Math.round(v)) < 1e-12 && Math.abs(v) < 1e12) {
          return String(Math.round(v));
        }
        return Number(v.toPrecision(6)).toString();
      }
      case 'const':
        return node.name === 'pi' ? 'π' : node.name;
      case 'var':
        return 'x';
      case 'unary': {
        const inner = formatAst(node.arg, 3);
        const s = `-${inner}`;
        return parentPrec > 3 ? `(${s})` : s;
      }
      case 'func':
        return `${node.name}(${formatAst(node.arg, 0)})`;
      case 'binary': {
        const precMap = { '+': 1, '-': 1, '*': 2, '/': 2, '^': 4 };
        const prec = precMap[node.op] || 0;
        const leftStr = formatAst(node.left, node.op === '^' ? prec + 1 : prec);
        const rightStr = formatAst(
          node.right,
          node.op === '-' || node.op === '/' ? prec + 1 : prec
        );
        let s;
        if (node.op === '*') {
          // Clean implicit multiplication like 3x or 2cos(x)
          const leftIsNum = node.left.type === 'number';
          const rightCanAttach =
            node.right.type === 'var' ||
            node.right.type === 'const' ||
            node.right.type === 'func' ||
            (node.right.type === 'binary' &&
              node.right.op === '^' &&
              (node.right.left.type === 'var' || node.right.left.type === 'const'));
          s = leftIsNum && rightCanAttach ? `${leftStr}${rightStr}` : `${leftStr} · ${rightStr}`;
        } else if (node.op === '^') {
          s = `${leftStr}^${rightStr}`;
        } else {
          s = `${leftStr} ${node.op} ${rightStr}`;
        }
        return prec < parentPrec ? `(${s})` : s;
      }
      default:
        return '';
    }
  }

  /**
   * Computes a robust numerical derivative f'(x) using 5-point central difference
   * with fallback to forward/backward differences near domain boundaries.
   */
  function numericalDerivative(fn, x) {
    const h = Math.max(1e-6, Math.abs(x) * 1e-6);
    const f1 = fn(x + h);
    const f_1 = fn(x - h);
    const f2 = fn(x + 2 * h);
    const f_2 = fn(x - 2 * h);

    if (
      Number.isFinite(f1) &&
      Number.isFinite(f_1) &&
      Number.isFinite(f2) &&
      Number.isFinite(f_2)
    ) {
      return (-f2 + 8 * f1 - 8 * f_1 + f_2) / (12 * h);
    }
    if (Number.isFinite(f1) && Number.isFinite(f_1)) {
      return (f1 - f_1) / (2 * h);
    }
    const f0 = fn(x);
    if (Number.isFinite(f0) && Number.isFinite(f1)) {
      return (f1 - f0) / h;
    }
    if (Number.isFinite(f0) && Number.isFinite(f_1)) {
      return (f0 - f_1) / h;
    }
    return NaN;
  }

  /**
   * Classifies an AST into constant, linear, polynomial (with degree), or nonlinear categories.
   */
  function classifyAst(ast, d1Ast, fn) {
    const funcsUsed = new Set();
    let hasDivisionByX = false;
    let hasNonIntPower = false;

    function walk(node) {
      if (!node) return;
      if (node.type === 'func') funcsUsed.add(node.name);
      if (node.type === 'binary' && node.op === '/' && dependsOnX(node.right)) {
        hasDivisionByX = true;
      }
      if (node.type === 'binary' && node.op === '^') {
        if (dependsOnX(node.right)) {
          funcsUsed.add('exp');
        } else if (dependsOnX(node.left)) {
          const expVal = evaluateAst(node.right, 0);
          if (!Number.isInteger(expVal) || expVal < 0) {
            hasNonIntPower = true;
          }
        }
      }
      if (node.arg) walk(node.arg);
      if (node.left) walk(node.left);
      if (node.right) walk(node.right);
    }
    walk(ast);

    // Check constant: d1Ast does not depend on x and evaluates to 0
    if (!dependsOnX(ast)) {
      const c = evaluateAst(ast, 0);
      return {
        category: 'constant',
        label: 'Constant Equation',
        isLinear: false,
        constantValue: c
      };
    }

    // Check linear: f'(x) does not depend on x (or simplifies to constant) and no poles/domain restrictions
    const d2Ast = simplifyAst(differentiateAst(d1Ast));
    const looksLinear =
      !dependsOnX(d1Ast) &&
      !hasDivisionByX &&
      !hasNonIntPower &&
      funcsUsed.size === 0;

    if (looksLinear) {
      const m = evaluateAst(d1Ast, 0);
      const b = evaluateAst(ast, 0);
      if (Number.isFinite(m) && Number.isFinite(b)) {
        if (Math.abs(m) < 1e-15) {
          return {
            category: 'constant',
            label: 'Constant Equation',
            isLinear: false,
            constantValue: b
          };
        }
        return {
          category: 'linear',
          label: 'Linear Equation',
          isLinear: true,
          slope: m,
          intercept: b,
          exactRoot: -b / m
        };
      }
    }

    // Also catch disguised linear equations like (2x + 4) - (2x + 1) = 0 -> constant
    if (d2Ast.type === 'number' && d2Ast.value === 0 && !hasDivisionByX && funcsUsed.size === 0) {
      const m = evaluateAst(d1Ast, 0);
      const b = evaluateAst(ast, 0);
      if (Number.isFinite(m) && Number.isFinite(b)) {
        if (Math.abs(m) < 1e-14) {
          return {
            category: 'constant',
            label: 'Constant Equation',
            isLinear: false,
            constantValue: b
          };
        }
        return {
          category: 'linear',
          label: 'Linear Equation',
          isLinear: true,
          slope: m,
          intercept: b,
          exactRoot: -b / m
        };
      }
    }

    // Determine helpful nonlinear label
    let label = 'Nonlinear Equation';
    const trigFns = ['sin', 'cos', 'tan', 'csc', 'sec', 'cot', 'asin', 'acos', 'atan'];
    const expLogFns = ['exp', 'ln', 'log', 'log10', 'log2'];

    const hasTrig = trigFns.some((f) => funcsUsed.has(f));
    const hasExpLog = expLogFns.some((f) => funcsUsed.has(f));

    if (hasTrig && hasExpLog) {
      label = 'Transcendental Equation';
    } else if (hasTrig) {
      label = 'Trigonometric Nonlinear';
    } else if (hasExpLog) {
      label = 'Exponential / Logarithmic';
    } else if (hasDivisionByX) {
      label = 'Rational Nonlinear';
    } else if (hasNonIntPower || funcsUsed.has('sqrt') || funcsUsed.has('cbrt')) {
      label = 'Radical Nonlinear';
    } else if (funcsUsed.size === 0) {
      const deg = estimatePolynomialDegree(ast);
      if (deg === 2) label = 'Quadratic (Degree 2)';
      else if (deg === 3) label = 'Cubic (Degree 3)';
      else if (deg && deg > 3) label = `Polynomial (Degree ${deg})`;
    }

    return {
      category: 'nonlinear',
      label,
      isLinear: false
    };
  }

  function estimatePolynomialDegree(node) {
    if (!node) return 0;
    switch (node.type) {
      case 'number':
      case 'const':
        return 0;
      case 'var':
        return 1;
      case 'unary':
        return estimatePolynomialDegree(node.arg);
      case 'binary': {
        const dl = estimatePolynomialDegree(node.left);
        const dr = estimatePolynomialDegree(node.right);
        if (dl === null || dr === null) return null;
        if (node.op === '+' || node.op === '-') return Math.max(dl, dr);
        if (node.op === '*') return dl + dr;
        if (node.op === '/' && dr === 0) return dl;
        if (node.op === '^' && dr === 0) {
          const exp = evaluateAst(node.right, 0);
          if (Number.isInteger(exp) && exp >= 0) return dl * exp;
        }
        return null;
      }
      default:
        return null;
    }
  }

  /**
   * Main entry point: parses a full equation ("LHS = RHS") or expression ("f(x)")
   * into an object with evaluate(x), derivative(x), formatted strings, and classification.
   */
  function parseEquation(input) {
    const normalized = normalizeText(input);
    const parts = normalized.split('=');

    if (parts.length > 2) {
      throw new Error('Please enter a single equation containing at most one "=" sign.');
    }

    let ast;
    let lhsAst = null;
    let rhsAst = null;
    let hasEquals = false;

    if (parts.length === 2) {
      const leftRaw = parts[0].trim();
      const rightRaw = parts[1].trim();
      if (!leftRaw || !rightRaw) {
        throw new Error('Both sides of the "=" sign must contain a valid expression.');
      }

      const leftLower = leftRaw.replace(/\s+/g, '').toLowerCase();
      const rightLower = rightRaw.replace(/\s+/g, '').toLowerCase();

      if (leftLower === 'f(x)' || leftLower === 'y') {
        ast = parseTokens(tokenize(rightRaw));
      } else if (rightLower === 'f(x)' || rightLower === 'y') {
        ast = parseTokens(tokenize(leftRaw));
      } else {
        hasEquals = true;
        lhsAst = parseTokens(tokenize(leftRaw));
        rhsAst = parseTokens(tokenize(rightRaw));
        // If RHS is literally 0, keep LHS cleanly as f(x)
        if (rhsAst.type === 'number' && rhsAst.value === 0) {
          ast = lhsAst;
        } else {
          ast = bin('-', lhsAst, rhsAst);
        }
      }
    } else {
      ast = parseTokens(tokenize(normalized));
    }

    const simplifiedAst = simplifyAst(ast);
    const derivativeAst = simplifyAst(differentiateAst(simplifiedAst));

    const f = (x) => evaluateAst(simplifiedAst, x);
    const dfSymbolic = (x) => evaluateAst(derivativeAst, x);
    const df = (x) => {
      const val = dfSymbolic(x);
      if (Number.isFinite(val)) return val;
      return numericalDerivative(f, x);
    };

    const classification = classifyAst(simplifiedAst, derivativeAst, f);

    return {
      rawInput: input.trim(),
      normalizedInput: normalized,
      hasEquals,
      ast: simplifiedAst,
      lhsAst,
      rhsAst,
      derivativeAst,
      fString: formatAst(simplifiedAst),
      dfString: formatAst(derivativeAst),
      f,
      df,
      lhsFn: lhsAst ? (x) => evaluateAst(lhsAst, x) : null,
      rhsFn: rhsAst ? (x) => evaluateAst(rhsAst, x) : null,
      classification
    };
  }

  return {
    parseEquation,
    evaluateAst,
    differentiateAst,
    simplifyAst,
    formatAst,
    numericalDerivative
  };
});
