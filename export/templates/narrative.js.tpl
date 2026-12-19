// narrative.js — Dialogue and branching narrative system

// Allowlisted expression language for narrative conditions. Expressions are
// parsed by a small recursive-descent parser and evaluated by walking the
// tree; no JavaScript is compiled or executed from project data.
// Supported: numbers, "strings" / 'strings', true/false, variables (must be
// defined), unary - + !, * / %, + -, < <= > >=, == != === !==, && & || |,
// and parentheses. Function calls, property access, brackets, and any other
// identifier or character are rejected.
const EXPRESSION_TOKEN = /\s*(?:(\d+(?:\.\d+)?)|"([^"]*)"|'([^']*)'|([A-Za-z_]\w*)|(===|!==|==|!=|<=|>=|&&|\|\||[<>+\-*\/%()!&|]))/y;
const EXPRESSION_BINARY_LEVELS = [
  ['||', '|'],
  ['&&', '&'],
  ['==', '!=', '===', '!=='],
  ['<', '<=', '>', '>='],
  ['+', '-'],
  ['*', '/', '%'],
];
const EXPRESSION_OPERATORS = {
  '||': (a, b) => a || b, '|': (a, b) => a || b,
  '&&': (a, b) => a && b, '&': (a, b) => a && b,
  '==': (a, b) => a == b, '!=': (a, b) => a != b,
  '===': (a, b) => a === b, '!==': (a, b) => a !== b,
  '<': (a, b) => a < b, '<=': (a, b) => a <= b,
  '>': (a, b) => a > b, '>=': (a, b) => a >= b,
  '+': (a, b) => a + b, '-': (a, b) => a - b,
  '*': (a, b) => a * b, '/': (a, b) => a / b, '%': (a, b) => a % b,
};

export function tokenizeNarrativeExpression(source) {
  const tokens = [];
  const text = String(source);
  EXPRESSION_TOKEN.lastIndex = 0;
  while (EXPRESSION_TOKEN.lastIndex < text.length) {
    const start = EXPRESSION_TOKEN.lastIndex;
    if (/^\s*$/.test(text.slice(start))) break;
    const match = EXPRESSION_TOKEN.exec(text);
    if (!match) throw new Error('Unexpected character at ' + start + ' in expression');
    const [, number, dq, sq, ident, op] = match;
    if (number !== undefined) tokens.push({ type: 'number', value: Number(number) });
    else if (dq !== undefined) tokens.push({ type: 'string', value: dq });
    else if (sq !== undefined) tokens.push({ type: 'string', value: sq });
    else if (ident !== undefined) tokens.push({ type: 'ident', value: ident });
    else tokens.push({ type: 'op', value: op });
  }
  return tokens;
}

export function evaluateNarrativeExpression(source, variables = {}) {
  const tokens = tokenizeNarrativeExpression(source);
  let pos = 0;
  const peek = () => tokens[pos];
  const isOp = (...ops) => peek()?.type === 'op' && ops.includes(peek().value);
  const expect = op => {
    if (!isOp(op)) throw new Error('Expected ' + op + ' in expression');
    pos++;
  };
  const resolveIdent = name => {
    if (name === 'true') return true;
    if (name === 'false') return false;
    if (!Object.prototype.hasOwnProperty.call(variables, name)) {
      throw new Error('Unknown variable: ' + name);
    }
    const value = variables[name];
    if (value === null || (typeof value !== 'number' && typeof value !== 'string' && typeof value !== 'boolean')) {
      throw new Error('Variable is not a number, string, or boolean: ' + name);
    }
    return value;
  };
  const parsePrimary = () => {
    const token = peek();
    if (!token) throw new Error('Unexpected end of expression');
    if (token.type === 'number' || token.type === 'string') { pos++; return token.value; }
    if (token.type === 'ident') {
      pos++;
      if (isOp('(')) throw new Error('Function calls are not allowed in expressions');
      return resolveIdent(token.value);
    }
    if (isOp('(')) {
      pos++;
      const value = parseLevel(0);
      expect(')');
      return value;
    }
    throw new Error('Unexpected token "' + token.value + '" in expression');
  };
  const parseUnary = () => {
    if (isOp('!')) { pos++; return !parseUnary(); }
    if (isOp('-')) { pos++; return -parseUnary(); }
    if (isOp('+')) { pos++; return +parseUnary(); }
    return parsePrimary();
  };
  const parseLevel = level => {
    if (level >= EXPRESSION_BINARY_LEVELS.length) return parseUnary();
    const ops = EXPRESSION_BINARY_LEVELS[level];
    let left = parseLevel(level + 1);
    while (isOp(...ops)) {
      const op = peek().value;
      pos++;
      const right = parseLevel(level + 1);
      left = EXPRESSION_OPERATORS[op](left, right);
    }
    return left;
  };

  if (tokens.length === 0) throw new Error('Empty expression');
  const result = parseLevel(0);
  if (pos !== tokens.length) throw new Error('Unexpected token "' + tokens[pos].value + '" in expression');
  return result;
}

export class NarrativeManager {
  constructor(nodes, variables = {}) {
    this.nodes = nodes;
    this.vars = variables;
    this.box = document.getElementById('narrative-box');
    this.portraitEl = document.getElementById('narrative-portrait');
    this.textEl = document.getElementById('narrative-text');
    this.choicesEl = document.getElementById('narrative-choices');
    this.onClose = null;
  }

  startDialogue(text, portraitTileId) {
    this.box.style.display = 'block';
    this.portraitEl.style.display = 'none';
    this.textEl.textContent = text;
    this.choicesEl.innerHTML = '';
    const btn = document.createElement('button');
    btn.className = 'narrative-choice';
    btn.textContent = 'Close';
    btn.addEventListener('click', () => { this.box.style.display = 'none'; if (this.onClose) this.onClose(null); });
    this.choicesEl.appendChild(btn);
  }

  // Narrative expressions use the allowlisted parser above. Invalid or unsafe
  // expressions log an error and evaluate to false.
  evaluateExpression(expr) {
    if (!expr) return true;
    try {
      return evaluateNarrativeExpression(expr, this.vars || {});
    } catch (e) {
      console.error('Narrative Expression Error:', e.message, expr);
      return false;
    }
  }

  evalCondition(node) {
    if (node.logicMode === 'expression') {
      return this.evaluateExpression(node.expression);
    }
    if (node.logicMode === 'variable') {
      const v = this.vars[node.varKey];
      const target = isNaN(node.varValue) ? node.varValue : parseFloat(node.varValue);
      switch(node.varOp) {
        case '==': return v == target;
        case '!=': return v != target;
        case '>':  return v > target;
        case '<':  return v < target;
        case '>=': return v >= target;
        case '<=': return v <= target;
      }
    }
    if (node.logicMode === 'flag') {
      return !!this.vars[node.conditionFlag];
    }
    return true; // fallback
  }

  startNode(node, callback) {
    // MC-005: Timer node implementation
    if (node.type === 'timer') {
      const delay = node.delay || 1000;
      setTimeout(() => {
        if (node.branches && node.branches[0]) {
          const next = this.nodes.find(n => n.id === node.branches[0].targetId);
          if (next) return this.startNode(next, callback);
        }
        callback(null);
      }, delay);
      return;
    }

    if (node.type === 'logic') {
      const result = this.evalCondition(node);
      const branchLabel = result ? 'True' : 'False';
      const branch = (node.branches || []).find(b => b.label === branchLabel);
      if (branch) {
        const next = this.nodes.find(n => n.id === branch.targetId);
        if (next) return this.startNode(next, callback);
      }
      return callback(null);
    }

    if (node.type === 'action') {
      // Math / Variable Ops
      if (node.mathVar) {
        const val = isNaN(node.mathValue) ? node.mathValue : parseFloat(node.mathValue);
        switch(node.mathOp) {
          case '=': this.vars[node.mathVar] = val; break;
          case '+': this.vars[node.mathVar] += val; break;
          case '-': this.vars[node.mathVar] -= val; break;
          case '*': this.vars[node.mathVar] *= val; break;
          case '/': this.vars[node.mathVar] /= val; break;
        }
      }
      // Action nodes automatically transition to first branch or finish
      if (node.branches && node.branches[0]) {
        const next = this.nodes.find(n => n.id === node.branches[0].targetId);
        if (next) return this.startNode(next, callback);
      }
      return callback(null);
    }

    this.box.style.display = 'block';
    this.onClose = callback;
    this.portraitEl.style.display = 'none';
    this.textEl.textContent = node.text || '';
    this.choicesEl.innerHTML = '';

    if (!node.branches || !node.branches.length) {
      const btn = document.createElement('button');
      btn.className = 'narrative-choice';
      btn.textContent = 'Continue';
      btn.addEventListener('click', () => { this.box.style.display = 'none'; callback(null); });
      this.choicesEl.appendChild(btn);
    } else {
      for (const branch of node.branches) {
        const btn = document.createElement('button');
        btn.className = 'narrative-choice';
        btn.textContent = branch.label || 'Continue';
        btn.addEventListener('click', () => { this.box.style.display = 'none'; callback(branch); });
        this.choicesEl.appendChild(btn);
      }
    }
  }
}