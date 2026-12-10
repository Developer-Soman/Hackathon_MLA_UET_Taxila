import * as acorn from 'acorn';

export const SUPPORTED_LANGUAGES = [
  { id: 'javascript', label: 'JavaScript', staticSupported: true },
  { id: 'nodejs', label: 'Node.js', staticSupported: true },
  { id: 'typescript', label: 'TypeScript', staticSupported: false },
  { id: 'python', label: 'Python', staticSupported: false },
  { id: 'java', label: 'Java', staticSupported: false },
  { id: 'cpp', label: 'C++', staticSupported: false },
];

export const RUBRIC_CATEGORIES = [
  {
    id: 'readability',
    name: 'Readability',
    weight: 0.2,
    description: 'Naming clarity, nesting depth, function size, and structural scannability.',
  },
  {
    id: 'security',
    name: 'Security',
    weight: 0.25,
    description: 'Injection sinks, unsafe dynamic execution, and credential exposure.',
  },
  {
    id: 'bestPractices',
    name: 'Best Practices',
    weight: 0.2,
    description: 'Modern language idioms, strict equality, and unused code avoidance.',
  },
  {
    id: 'maintainability',
    name: 'Maintainability',
    weight: 0.15,
    description: 'Modularity, parameter counts, and ease of safe modification.',
  },
  {
    id: 'errorHandling',
    name: 'Error Handling',
    weight: 0.1,
    description: 'Boundary guards, non-empty catch blocks, and failure-path resilience.',
  },
  {
    id: 'complexity',
    name: 'Complexity',
    weight: 0.1,
    description: 'Cyclomatic branching complexity and control-flow simplicity.',
  },
];

const SEVERITY_DEDUCTIONS = {
  critical: 25,
  high: 18,
  medium: 10,
  low: 5,
  info: 0,
};

export function detectLanguageFromCode(code) {
  const src = String(code || '');
  if (!src.trim()) return 'javascript';

  if (/#include\s*<|std::\w+|cout\s*<<|cin\s*>>|nullptr\b/.test(src)) {
    return 'cpp';
  }
  if (/\bpublic\s+class\b|\bSystem\.out\.print|\bpublic\s+static\s+void\s+main\b|\bArrayList\s*</.test(src)) {
    return 'java';
  }
  if (/^\s*def\s+\w+\s*\(.*\)\s*:|^\s*elif\s+|^\s*except\b.*:/m.test(src)) {
    return 'python';
  }
  if (/:\s*(string|number|boolean|Record<|Array<)\b|\binterface\s+\w+\s*\{/.test(src)) {
    return 'typescript';
  }
  if (/\brequire\s*\(|process\.env\b|module\.exports\b/.test(src)) {
    return 'nodejs';
  }
  return 'javascript';
}

export function normalizeLanguage(language, code = '') {
  const raw = String(language || 'auto').trim().toLowerCase();
  if (raw === 'auto' || raw === 'auto-detect') {
    const detected = detectLanguageFromCode(code);
    return SUPPORTED_LANGUAGES.find((l) => l.id === detected) || SUPPORTED_LANGUAGES[0];
  }
  const aliasMap = {
    js: 'javascript',
    javascript: 'javascript',
    node: 'nodejs',
    'node.js': 'nodejs',
    nodejs: 'nodejs',
    ts: 'typescript',
    typescript: 'typescript',
    py: 'python',
    python: 'python',
    java: 'java',
    'c++': 'cpp',
    cpp: 'cpp',
  };
  const id = aliasMap[raw] || 'javascript';
  return SUPPORTED_LANGUAGES.find((l) => l.id === id) || SUPPORTED_LANGUAGES[0];
}

function parseJavaScriptAst(code) {
  try {
    return {
      ast: acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'module', locations: true }),
      sourceType: 'module',
      syntaxError: null,
    };
  } catch (moduleErr) {
    try {
      return {
        ast: acorn.parse(code, { ecmaVersion: 'latest', sourceType: 'script', locations: true }),
        sourceType: 'script',
        syntaxError: null,
      };
    } catch (scriptErr) {
      return {
        ast: null,
        sourceType: null,
        syntaxError: {
          message: moduleErr.message,
          line: moduleErr.loc?.line || 1,
          column: (moduleErr.loc?.column ?? 0) + 1,
        },
      };
    }
  }
}

function walkAst(node, visitors, state = { depth: 0 }) {
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string') {
    const enter = visitors[node.type];
    if (enter) enter(node, state);
  }
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end') continue;
    const child = node[key];
    if (Array.isArray(child)) {
      for (const item of child) {
        if (item && typeof item.type === 'string') {
          walkAst(item, visitors, state);
        }
      }
    } else if (child && typeof child.type === 'string') {
      walkAst(child, visitors, state);
    }
  }
}

function extractFlowFromAst(ast) {
  const nodes = [{ id: 'start', label: 'Program Start', type: 'entry' }];
  const edges = [];
  let prevId = 'start';
  let seq = 0;

  function addNode(label, type, fromId = prevId, edgeLabel = '') {
    if (nodes.length >= 14) return fromId;
    const id = `n${++seq}`;
    nodes.push({ id, label: label.slice(0, 46), type });
    edges.push({ from: fromId, to: id, label: edgeLabel });
    return id;
  }

  function processStatements(stmts, depth = 0) {
    for (const stmt of stmts || []) {
      if (nodes.length >= 14) break;
      if (stmt.type === 'FunctionDeclaration' && stmt.id?.name) {
        prevId = addNode(`fn ${stmt.id.name}()`, 'function');
        if (depth < 1 && stmt.body?.body) {
          processStatements(stmt.body.body, depth + 1);
        }
      } else if (stmt.type === 'VariableDeclaration') {
        const names = stmt.declarations.map((d) => d.id?.name).filter(Boolean).join(', ');
        if (names) prevId = addNode(`define ${names}`, 'process');
      } else if (stmt.type === 'IfStatement') {
        const condId = addNode('if condition', 'decision');
        const thenId = addNode('then branch', 'process', condId, 'true');
        if (stmt.alternate) {
          addNode('else branch', 'process', condId, 'false');
        }
        prevId = thenId;
      } else if (
        stmt.type === 'ForStatement' ||
        stmt.type === 'ForOfStatement' ||
        stmt.type === 'ForInStatement' ||
        stmt.type === 'WhileStatement'
      ) {
        const loopId = addNode('loop iteration', 'loop');
        edges.push({ from: loopId, to: loopId, label: 'next' });
        prevId = loopId;
      } else if (stmt.type === 'TryStatement') {
        const tryId = addNode('try block', 'process');
        if (stmt.handler) {
          addNode('catch error', 'error', tryId, 'throws');
        }
        prevId = tryId;
      } else if (stmt.type === 'ReturnStatement') {
        prevId = addNode('return output', 'output');
      } else if (stmt.type === 'ExpressionStatement' && stmt.expression?.type === 'CallExpression') {
        const callee =
          stmt.expression.callee?.name ||
          stmt.expression.callee?.property?.name ||
          'call()';
        prevId = addNode(`call ${callee}()`, 'process');
      }
    }
  }

  processStatements(ast.body, 0);

  if (prevId !== 'start' && nodes[nodes.length - 1]?.type !== 'output') {
    addNode('End / Output', 'output', prevId);
  }

  return { nodes, edges };
}

function extractFlowHeuristic(code, langId) {
  const nodes = [{ id: 'start', label: `${langId.toUpperCase()} Start`, type: 'entry' }];
  const edges = [];
  let prevId = 'start';
  let seq = 0;

  function push(label, type, edgeLabel = '') {
    if (nodes.length >= 12) return;
    const id = `h${++seq}`;
    nodes.push({ id, label: label.slice(0, 44), type });
    edges.push({ from: prevId, to: id, label: edgeLabel });
    prevId = id;
  }

  const lines = String(code || '').split(/\r?\n/);
  for (const raw of lines) {
    if (nodes.length >= 12) break;
    const line = raw.trim();
    if (!line || line.startsWith('//') || line.startsWith('#')) continue;

    if (/^(public\s+)?(class|struct)\s+\w+/.test(line)) {
      push(line.replace(/\{.*$/, '').trim(), 'function');
    } else if (/^(def|void|int|double|public|private|static)\s+[\w:<>\[\]]+\s*\(/.test(line)) {
      push(line.replace(/[:{].*$/, '').trim(), 'function');
    } else if (/^(for|while)\b/.test(line)) {
      push('loop iteration', 'loop');
    } else if (/^(if|elif)\b/.test(line)) {
      push('conditional branch', 'decision', 'check');
    } else if (/^try\b/.test(line)) {
      push('try block', 'process');
    } else if (/^(catch|except)\b/.test(line)) {
      push('handle exception', 'error', 'error');
    } else if (/^(return|cout|System\.out|print\()/.test(line)) {
      push('return / output', 'output');
    }
  }

  if (nodes.length === 1) {
    push('Sequential execution', 'process');
    push('Program output', 'output');
  }
  return { nodes, edges };
}

export function analyzeCodeDeterministic(code, languageInput) {
  const lang = normalizeLanguage(languageInput, code);
  const lines = String(code || '').split(/\r?\n/);

  if (!lang.staticSupported) {
    return {
      language: lang.id,
      languageLabel: lang.label,
      staticSupported: false,
      syntaxValid: null,
      verificationStatus: 'unavailable',
      verificationLabel: `Verification unavailable (deterministic AST checks only support JavaScript/Node.js; ${lang.label} uses AI structural review).`,
      metrics: {
        lineCount: lines.length,
        functionCount: null,
        maxNestingDepth: null,
        cyclomaticComplexity: null,
      },
      findings: [],
      flow: extractFlowHeuristic(code, lang.id),
    };
  }

  const parsed = parseJavaScriptAst(code);
  if (parsed.syntaxError) {
    return {
      language: lang.id,
      languageLabel: lang.label,
      staticSupported: true,
      syntaxValid: false,
      verificationStatus: 'syntax_failed',
      verificationLabel: `Syntax check failed at line ${parsed.syntaxError.line}, col ${parsed.syntaxError.column}: ${parsed.syntaxError.message}`,
      metrics: {
        lineCount: lines.length,
        functionCount: 0,
        maxNestingDepth: 0,
        cyclomaticComplexity: 1,
      },
      findings: [
        {
          id: `syntax-${parsed.syntaxError.line}`,
          source: 'deterministic',
          kind: 'syntax_error',
          category: 'bestPractices',
          severity: 'critical',
          title: 'JavaScript Syntax Error',
          lineStart: parsed.syntaxError.line,
          lineEnd: parsed.syntaxError.line,
          evidence: parsed.syntaxError.message,
          consequence: 'Code cannot be parsed or executed until syntax is fixed.',
          recommendation: `Fix the syntax error near line ${parsed.syntaxError.line}, column ${parsed.syntaxError.column}.`,
        },
      ],
      flow: null,
    };
  }

  const ast = parsed.ast;
  const findings = [];
  const declaredVars = new Map();
  const referencedVars = new Set();
  let functionCount = 0;
  let complexity = 1;
  let maxNestingDepth = 0;

  function computeDepth(node, currentDepth = 0) {
    if (!node || typeof node !== 'object') return;
    const isNesting =
      node.type === 'IfStatement' ||
      node.type === 'ForStatement' ||
      node.type === 'ForOfStatement' ||
      node.type === 'ForInStatement' ||
      node.type === 'WhileStatement' ||
      node.type === 'TryStatement';
    const nextDepth = isNesting ? currentDepth + 1 : currentDepth;
    if (nextDepth > maxNestingDepth) maxNestingDepth = nextDepth;

    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end') continue;
      const child = node[key];
      if (Array.isArray(child)) {
        for (const item of child) {
          if (item && typeof item.type === 'string') computeDepth(item, nextDepth);
        }
      } else if (child && typeof child.type === 'string') {
        computeDepth(child, nextDepth);
      }
    }
  }
  computeDepth(ast, 0);

  function addFinding(f) {
    if (!findings.some((existing) => existing.id === f.id)) {
      findings.push({ source: 'deterministic', ...f });
    }
  }

  walkAst(ast, {
    VariableDeclaration(node) {
      if (node.kind === 'var') {
        addFinding({
          id: `var-usage-${node.loc.start.line}`,
          kind: 'improvement',
          category: 'bestPractices',
          severity: 'low',
          title: 'Legacy `var` declaration',
          lineStart: node.loc.start.line,
          lineEnd: node.loc.end.line,
          evidence: '`var` is function-scoped and can cause accidental hoisting bugs.',
          consequence: 'Variables may leak across block boundaries.',
          recommendation: 'Prefer `const` for immutable bindings and `let` for reassigned variables.',
        });
      }
      for (const decl of node.declarations) {
        if (decl.id?.type === 'Identifier') {
          declaredVars.set(decl.id.name, decl.loc.start.line);
        }
      }
    },
    Identifier(node) {
      referencedVars.add(node.name);
    },
    BinaryExpression(node) {
      if (node.operator === '==' || node.operator === '!=') {
        addFinding({
          id: `loose-eq-${node.loc.start.line}`,
          kind: 'potential_runtime',
          category: 'bestPractices',
          severity: 'low',
          title: `Loose equality operator (${node.operator})`,
          lineStart: node.loc.start.line,
          lineEnd: node.loc.end.line,
          evidence: `Uses \`${node.operator}\` which performs implicit type coercion.`,
          consequence: 'Unexpected truthy/falsy matches (e.g., `0 == ""` is true).',
          recommendation: `Use strict equality (\`${node.operator}=\`).`,
        });
      }
    },
    CallExpression(node) {
      const calleeName = node.callee?.name || node.callee?.property?.name || '';
      if (calleeName === 'eval') {
        addFinding({
          id: `eval-call-${node.loc.start.line}`,
          kind: 'potential_runtime',
          category: 'security',
          severity: 'critical',
          title: 'Unsafe `eval()` call',
          lineStart: node.loc.start.line,
          lineEnd: node.loc.end.line,
          evidence: 'Dynamic code execution via `eval()` found.',
          consequence: 'Allows arbitrary code execution if any input reaches `eval()`.',
          recommendation: 'Replace `eval()` with safe data parsing (such as `JSON.parse`) or explicit dispatch maps.',
        });
      }
      if (calleeName === 'Function' && node.parent?.type === 'NewExpression') {
        addFinding({
          id: `new-fn-${node.loc.start.line}`,
          kind: 'potential_runtime',
          category: 'security',
          severity: 'high',
          title: 'Dynamic `Function` constructor',
          lineStart: node.loc.start.line,
          lineEnd: node.loc.end.line,
          evidence: 'Dynamic code evaluation can introduce code-injection risks.',
          consequence: 'Untrusted strings could execute as JavaScript.',
          recommendation: 'Avoid dynamic function construction; use structured functions instead.',
        });
      }
      if (calleeName === 'parse' && node.callee?.object?.name === 'JSON') {
        // Note: handled cleanly if inside try/catch; flagged lightly if no try/catch in whole file
        if (!code.includes('try')) {
          addFinding({
            id: `unguarded-json-parse-${node.loc.start.line}`,
            kind: 'potential_runtime',
            category: 'errorHandling',
            severity: 'medium',
            title: 'Unguarded `JSON.parse()` call',
            lineStart: node.loc.start.line,
            lineEnd: node.loc.end.line,
            evidence: '`JSON.parse()` throws SyntaxError on malformed or empty input.',
            consequence: 'Unhandled exception can crash the request or component.',
            recommendation: 'Wrap `JSON.parse()` in a `try/catch` block and validate the parsed shape.',
          });
        }
      }
    },
    AssignmentExpression(node) {
      const prop = node.left?.property?.name;
      if (prop === 'innerHTML' || prop === 'outerHTML') {
        addFinding({
          id: `dom-xss-${node.loc.start.line}`,
          kind: 'potential_runtime',
          category: 'security',
          severity: 'high',
          title: `Direct \`${prop}\` assignment`,
          lineStart: node.loc.start.line,
          lineEnd: node.loc.end.line,
          evidence: `Assigning to \`${prop}\` parses HTML and can execute scripts if input is untrusted.`,
          consequence: 'Cross-site scripting (XSS) vulnerability.',
          recommendation: 'Use `textContent` for plain text or sanitize HTML before insertion.',
        });
      }
    },
    CatchClause(node) {
      complexity += 1;
      if (!node.body?.body || node.body.body.length === 0) {
        addFinding({
          id: `empty-catch-${node.loc.start.line}`,
          kind: 'logical_bug',
          category: 'errorHandling',
          severity: 'medium',
          title: 'Empty `catch` block',
          lineStart: node.loc.start.line,
          lineEnd: node.loc.end.line,
          evidence: 'Errors are silently swallowed with no logging or fallback.',
          consequence: 'Failures become invisible and difficult to debug.',
          recommendation: 'Log, rethrow, or handle the caught error explicitly.',
        });
      }
    },
    IfStatement() {
      complexity += 1;
    },
    ForStatement() {
      complexity += 1;
    },
    ForInStatement() {
      complexity += 1;
    },
    ForOfStatement() {
      complexity += 1;
    },
    WhileStatement() {
      complexity += 1;
    },
    DoWhileStatement() {
      complexity += 1;
    },
    SwitchCase(node) {
      if (node.test) complexity += 1;
    },
    ConditionalExpression() {
      complexity += 1;
    },
    LogicalExpression() {
      complexity += 1;
    },
    FunctionDeclaration(node) {
      functionCount += 1;
      const fnLines = node.loc.end.line - node.loc.start.line + 1;
      if (fnLines > 35) {
        addFinding({
          id: `long-fn-${node.loc.start.line}`,
          kind: 'improvement',
          category: 'maintainability',
          severity: 'medium',
          title: `Long function \`${node.id?.name || 'anonymous'}\` (${fnLines} lines)`,
          lineStart: node.loc.start.line,
          lineEnd: node.loc.end.line,
          evidence: `Function spans ${fnLines} lines (recommended <= 35 lines).`,
          consequence: 'Harder to read, test, and reuse.',
          recommendation: 'Split into smaller single-purpose helper functions.',
        });
      }
      if ((node.params?.length || 0) > 4) {
        addFinding({
          id: `many-params-${node.loc.start.line}`,
          kind: 'improvement',
          category: 'maintainability',
          severity: 'low',
          title: `Too many parameters (${node.params.length})`,
          lineStart: node.loc.start.line,
          lineEnd: node.loc.start.line,
          evidence: 'Functions with more than 4 positional parameters are error-prone to call.',
          consequence: 'Callers may pass arguments in the wrong order.',
          recommendation: 'Group related parameters into an options object.',
        });
      }
    },
  });

  if (maxNestingDepth > 3) {
    addFinding({
      id: 'deep-nesting',
      kind: 'improvement',
      category: 'readability',
      severity: 'medium',
      title: `Deeply nested control flow (depth ${maxNestingDepth})`,
      lineStart: 1,
      lineEnd: lines.length,
      evidence: `Maximum nesting depth is ${maxNestingDepth} (recommended <= 3).`,
      consequence: 'Increases cognitive load when tracing branches.',
      recommendation: 'Use early returns (guard clauses) to flatten nested blocks.',
    });
  }

  if (complexity > 10) {
    addFinding({
      id: 'high-complexity',
      kind: 'improvement',
      category: 'complexity',
      severity: 'medium',
      title: `Elevated cyclomatic complexity (${complexity})`,
      lineStart: 1,
      lineEnd: lines.length,
      evidence: `Detected ${complexity} decision paths across the snippet.`,
      consequence: 'Requires more test cases and increases risk of missed edge cases.',
      recommendation: 'Extract branch-heavy logic into small pure helpers or lookup tables.',
    });
  }

  // Hardcoded secret-like assignment check
  lines.forEach((lineText, idx) => {
    if (/(api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]{8,}['"]/i.test(lineText)) {
      addFinding({
        id: `hardcoded-secret-${idx + 1}`,
        kind: 'potential_runtime',
        category: 'security',
        severity: 'high',
        title: 'Possible hardcoded credential or secret',
        lineStart: idx + 1,
        lineEnd: idx + 1,
        evidence: 'String literal assigned to a secret-like identifier.',
        consequence: 'Credentials committed to source code can be leaked.',
        recommendation: 'Move secrets into environment variables or a secure secret store.',
      });
    }
  });

  // Unused top-level variable heuristic
  for (const [name, line] of declaredVars.entries()) {
    // Identifier count check via regex word boundary: declared once means never referenced elsewhere
    const matches = code.match(new RegExp(`\\b${name}\\b`, 'g'));
    if (matches && matches.length === 1 && !name.startsWith('_')) {
      addFinding({
        id: `unused-var-${name}-${line}`,
        kind: 'improvement',
        category: 'bestPractices',
        severity: 'low',
        title: `Unused variable \`${name}\``,
        lineStart: line,
        lineEnd: line,
        evidence: `\`${name}\` is declared on line ${line} but never referenced.`,
        consequence: 'Dead code clutters the module and obscures intent.',
        recommendation: `Remove \`${name}\` or use it if it was intended to be returned/checked.`,
      });
    }
  }

  return {
    language: lang.id,
    languageLabel: lang.label,
    staticSupported: true,
    syntaxValid: true,
    verificationStatus: findings.length === 0 ? 'static_passed' : 'static_issues_found',
    verificationLabel:
      findings.length === 0
        ? 'Syntax validation & static AST checks passed (code was not executed).'
        : `Syntax validation passed; static AST checks found ${findings.length} item(s) (code was not executed).`,
    metrics: {
      lineCount: lines.length,
      functionCount,
      maxNestingDepth,
      cyclomaticComplexity: complexity,
    },
    findings,
    flow: extractFlowFromAst(ast),
  };
}

export function buildQualityReport(deterministic, aiFindings = [], aiCategoryNotes = {}) {
  const combinedFindings = [...(deterministic.findings || [])];

  for (const item of aiFindings) {
    const category = RUBRIC_CATEGORIES.some((c) => c.id === item.category)
      ? item.category
      : 'bestPractices';
    const lineStart = Number(item.lineStart) || 1;
    // Avoid duplicate penalty for the same category + line
    const duplicate = combinedFindings.some(
      (f) => f.category === category && Math.abs((f.lineStart || 1) - lineStart) <= 1
    );
    if (!duplicate) {
      combinedFindings.push({
        id: `ai-${category}-${lineStart}-${combinedFindings.length}`,
        source: 'ai',
        kind: item.kind || 'logical_bug',
        category,
        severity: ['critical', 'high', 'medium', 'low', 'info'].includes(item.severity)
          ? item.severity
          : 'medium',
        title: item.title || 'AI-identified issue',
        lineStart,
        lineEnd: Number(item.lineEnd) || lineStart,
        evidence: item.evidence || '',
        consequence: item.consequence || '',
        recommendation: item.recommendation || '',
      });
    }
  }

  const maxCap = deterministic.staticSupported ? 100 : 85;
  const categories = RUBRIC_CATEGORIES.map((cat) => {
    const catFindings = combinedFindings.filter((f) => f.category === cat.id);
    let score = maxCap;
    for (const f of catFindings) {
      score -= SEVERITY_DEDUCTIONS[f.severity] ?? 5;
    }
    score = Math.max(0, Math.min(maxCap, score));

    const recommendations = Array.from(
      new Set(catFindings.map((f) => f.recommendation).filter(Boolean))
    );
    if (recommendations.length === 0 && aiCategoryNotes[cat.id]) {
      recommendations.push(aiCategoryNotes[cat.id]);
    }

    return {
      id: cat.id,
      name: cat.name,
      weight: cat.weight,
      description: cat.description,
      score,
      findings: catFindings,
      recommendations,
    };
  });

  const overallScore = Math.round(
    categories.reduce((acc, cat) => acc + cat.score * cat.weight, 0)
  );

  const severityDistribution = {
    critical: combinedFindings.filter((f) => f.severity === 'critical').length,
    high: combinedFindings.filter((f) => f.severity === 'high').length,
    medium: combinedFindings.filter((f) => f.severity === 'medium').length,
    low: combinedFindings.filter((f) => f.severity === 'low').length,
  };

  const limitations = [
    'DebugSage scores are internal rubric measurements, not official certifications or runtime guarantees.',
    'Submitted code is never executed; runtime behavior is inferred statically.',
  ];
  if (!deterministic.staticSupported) {
    limitations.push(
      `Deterministic AST checks are unavailable for ${deterministic.languageLabel}; category scores are capped at 85/100.`
    );
  }

  return {
    overallScore,
    maxPossibleScore: maxCap,
    categories,
    findings: combinedFindings,
    severityDistribution,
    rubric: {
      deductions: SEVERITY_DEDUCTIONS,
      staticSupported: deterministic.staticSupported,
    },
    limitations,
  };
}

export function compareQualityReports(before, after) {
  const categoryDeltas = before.categories.map((bCat) => {
    const aCat = after.categories.find((c) => c.id === bCat.id) || bCat;
    return {
      id: bCat.id,
      name: bCat.name,
      before: bCat.score,
      after: aCat.score,
      delta: aCat.score - bCat.score,
    };
  });

  const beforeTitles = new Set((before.findings || []).map((f) => f.title));
  const afterTitles = new Set((after.findings || []).map((f) => f.title));

  const resolvedIssues = (before.findings || []).filter((f) => !afterTitles.has(f.title));
  const remainingIssues = (after.findings || []).filter((f) => beforeTitles.has(f.title));
  const newIssues = (after.findings || []).filter((f) => !beforeTitles.has(f.title));

  return {
    beforeOverall: before.overallScore,
    afterOverall: after.overallScore,
    overallDelta: after.overallScore - before.overallScore,
    categoryDeltas,
    resolvedIssues,
    remainingIssues,
    newIssues,
  };
}

export function computeLineDiff(beforeText, afterText) {
  const a = String(beforeText || '').split(/\r?\n/);
  const b = String(afterText || '').split(/\r?\n/);
  const rows = [];
  const maxLen = Math.max(a.length, b.length);

  for (let i = 0; i < maxLen; i += 1) {
    const lineA = a[i];
    const lineB = b[i];
    if (lineA === lineB) {
      rows.push({ type: 'same', line: i + 1, text: lineA });
    } else {
      if (lineA !== undefined) {
        rows.push({ type: 'removed', line: i + 1, text: lineA });
      }
      if (lineB !== undefined) {
        rows.push({ type: 'added', line: i + 1, text: lineB });
      }
    }
  }
  return rows;
}
