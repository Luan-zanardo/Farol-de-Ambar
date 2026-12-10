#!/usr/bin/env node
/**
 * Bundler autocontido para Farol de Âmbar.
 * Usa apenas módulos nativos do Node.js (node:fs, node:path, node:url).
 * Gera dist/farol-de-ambar.html 100% offline sem dependências externas.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

const ENTRY_HTML = path.join(ROOT_DIR, 'index.html');
const ENTRY_CSS = path.join(ROOT_DIR, 'src/ui/styles.css');
const OUT_DIR = path.join(ROOT_DIR, 'dist');
const OUT_HTML = path.join(OUT_DIR, 'farol-de-ambar.html');

// Ordem topológica definida em SPEC.md Seção 2
const MODULE_ORDER = [
  'src/engine/constants.js',
  'src/engine/audio.js',
  'src/engine/simulation.js',
  'src/engine/renderer.js',
  'src/engine/game.js',
  'src/ui/app.js',
];

const REGEX_PREV_KEYWORDS = new Set([
  'return',
  'case',
  'throw',
  'typeof',
  'void',
  'delete',
  'in',
  'instanceof',
  'of',
  'new',
  'else',
  'do',
  'yield',
  'await',
  'export',
  'default',
]);

function isIdentStart(ch) {
  return (
    (ch >= 'a' && ch <= 'z') ||
    (ch >= 'A' && ch <= 'Z') ||
    ch === '_' ||
    ch === '$'
  );
}

function isIdentPart(ch) {
  return isIdentStart(ch) || (ch >= '0' && ch <= '9');
}

function isWhitespace(ch) {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r' || ch === '\f' || ch === '\v';
}

function resolveModuleId(fromModuleId, specifier) {
  const fromDir = path.posix.dirname(fromModuleId);
  return path.posix.normalize(path.posix.join(fromDir, specifier));
}

function skipWsAndComments(src, pos) {
  const len = src.length;
  let i = pos;
  while (i < len) {
    const ch = src[i];
    if (isWhitespace(ch)) {
      i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < len && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < len && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    break;
  }
  return i;
}

function readIdent(src, pos) {
  if (pos >= src.length || !isIdentStart(src[pos])) return null;
  let end = pos + 1;
  while (end < src.length && isIdentPart(src[end])) end++;
  return { name: src.slice(pos, end), end };
}

function readStringLiteral(src, pos) {
  const quote = src[pos];
  if (quote !== "'" && quote !== '"') return null;
  let i = pos + 1;
  let val = '';
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      val += src[i + 1] ?? '';
      i += 2;
      continue;
    }
    if (ch === quote) {
      return { value: val, end: i + 1 };
    }
    val += ch;
    i++;
  }
  throw new Error(`String literal não fechada na posição ${pos}`);
}

function skipString(src, pos) {
  const quote = src[pos];
  let i = pos + 1;
  while (i < src.length) {
    if (src[i] === '\\') {
      i += 2;
      continue;
    }
    if (src[i] === quote) return i + 1;
    i++;
  }
  return src.length;
}

function skipRegex(src, pos) {
  let i = pos + 1;
  let inClass = false;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '\\') {
      i += 2;
      continue;
    }
    if (ch === '[') {
      inClass = true;
      i++;
      continue;
    }
    if (ch === ']') {
      inClass = false;
      i++;
      continue;
    }
    if (ch === '/' && !inClass) {
      i++;
      while (i < src.length && isIdentStart(src[i])) i++;
      return i;
    }
    i++;
  }
  return src.length;
}

function parseNamedSpecifiers(braceBody) {
  // Remove comentários dentro de { ... }
  const cleaned = braceBody
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/\/\/[^\n]*/g, ' ');
  return cleaned
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const m = part.match(/^([A-Za-z_$][\w$]*)\s+as\s+([A-Za-z_$][\w$]*)$/);
      if (m) return { imported: m[1], local: m[2] };
      return { imported: part, local: part };
    });
}

function extractBindingNamesFromPattern(src, pos) {
  // Extrai identificadores ligados por const/let/var (ident, { a, b: c }, [x, y])
  const names = [];
  let i = skipWsAndComments(src, pos);

  function parsePattern() {
    i = skipWsAndComments(src, i);
    const ch = src[i];
    if (ch === '{') {
      i++;
      while (i < src.length) {
        i = skipWsAndComments(src, i);
        if (src[i] === '}') {
          i++;
          break;
        }
        if (src.slice(i, i + 3) === '...') {
          i += 3;
          parsePattern();
          i = skipWsAndComments(src, i);
          if (src[i] === ',') i++;
          continue;
        }
        const key = readIdent(src, i);
        if (!key) break;
        i = skipWsAndComments(src, key.end);
        if (src[i] === ':') {
          i++;
          parsePattern();
        } else {
          names.push(key.name);
        }
        i = skipWsAndComments(src, i);
        if (src[i] === '=') {
          i = skipInitializerExpr(src, i + 1, ',}');
        }
        i = skipWsAndComments(src, i);
        if (src[i] === ',') i++;
      }
      return;
    }
    if (ch === '[') {
      i++;
      while (i < src.length) {
        i = skipWsAndComments(src, i);
        if (src[i] === ']') {
          i++;
          break;
        }
        if (src[i] === ',') {
          i++;
          continue;
        }
        if (src.slice(i, i + 3) === '...') {
          i += 3;
        }
        parsePattern();
        i = skipWsAndComments(src, i);
        if (src[i] === '=') {
          i = skipInitializerExpr(src, i + 1, ',]');
        }
        i = skipWsAndComments(src, i);
        if (src[i] === ',') i++;
      }
      return;
    }
    const id = readIdent(src, i);
    if (id) {
      names.push(id.name);
      i = id.end;
    }
  }

  // Pode haver múltiplos declaradores separados por vírgula no mesmo const/let/var
  while (i < src.length) {
    parsePattern();
    i = skipWsAndComments(src, i);
    if (src[i] === '=') {
      i = skipInitializerExpr(src, i + 1, ',;\n');
    }
    i = skipWsAndComments(src, i);
    if (src[i] === ',') {
      i++;
      continue;
    }
    break;
  }

  return names;
}

function skipInitializerExpr(src, pos, stopChars) {
  let i = pos;
  let bDepth = 0;
  let pDepth = 0;
  let kDepth = 0;
  const tplStack = [];

  while (i < src.length) {
    const ch = src[i];
    if (tplStack.length > 0 && tplStack[tplStack.length - 1] === 'tpl') {
      if (ch === '\\') {
        i += 2;
        continue;
      }
      if (ch === '`') {
        tplStack.pop();
        i++;
        continue;
      }
      if (ch === '$' && src[i + 1] === '{') {
        tplStack.push(0);
        i += 2;
        continue;
      }
      i++;
      continue;
    }

    if (ch === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (ch === "'" || ch === '"') {
      i = skipString(src, i);
      continue;
    }
    if (ch === '`') {
      tplStack.push('tpl');
      i++;
      continue;
    }

    if (tplStack.length > 0 && typeof tplStack[tplStack.length - 1] === 'number') {
      if (ch === '{') tplStack[tplStack.length - 1]++;
      else if (ch === '}') {
        if (tplStack[tplStack.length - 1] === 0) {
          tplStack.pop();
        } else {
          tplStack[tplStack.length - 1]--;
        }
      }
      i++;
      continue;
    }

    if (bDepth === 0 && pDepth === 0 && kDepth === 0 && stopChars.includes(ch)) {
      return i;
    }

    if (ch === '{') bDepth++;
    else if (ch === '}') bDepth--;
    else if (ch === '(') pDepth++;
    else if (ch === ')') pDepth--;
    else if (ch === '[') kDepth++;
    else if (ch === ']') kDepth--;

    i++;
  }
  return i;
}

/**
 * Transforma um módulo ESM em corpo compatível com (__exports, __require, __export).
 */
export function transformEsmModule(source, moduleId) {
  let out = '';
  let i = 0;
  const len = source.length;
  let braceDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  const tplStack = []; // 'tpl' ou contador de chaves de expressão ${...}

  let prevSigType = 'punct'; // 'ident' | 'number' | 'close' | 'punct' | 'dot'
  let prevSigIdent = '';
  let tempCounter = 0;
  const localExports = [];

  function canStartRegex() {
    if (prevSigType === 'punct') return true;
    if (prevSigType === 'ident' && REGEX_PREV_KEYWORDS.has(prevSigIdent)) return true;
    return false;
  }

  while (i < len) {
    const ch = source[i];

    // Dentro de template literal
    if (tplStack.length > 0 && tplStack[tplStack.length - 1] === 'tpl') {
      if (ch === '\\') {
        out += source.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (ch === '`') {
        tplStack.pop();
        out += '`';
        i++;
        prevSigType = 'close';
        prevSigIdent = '';
        continue;
      }
      if (ch === '$' && source[i + 1] === '{') {
        tplStack.push(0);
        out += '${';
        i += 2;
        prevSigType = 'punct';
        prevSigIdent = '';
        continue;
      }
      out += ch;
      i++;
      continue;
    }

    // Comentários
    if (ch === '/' && source[i + 1] === '/') {
      const start = i;
      i += 2;
      while (i < len && source[i] !== '\n') i++;
      out += source.slice(start, i);
      continue;
    }
    if (ch === '/' && source[i + 1] === '*') {
      const start = i;
      i += 2;
      while (i < len && !(source[i] === '*' && source[i + 1] === '/')) i++;
      i += 2;
      out += source.slice(start, i);
      continue;
    }

    // Strings
    if (ch === "'" || ch === '"') {
      const end = skipString(source, i);
      out += source.slice(i, end);
      i = end;
      prevSigType = 'close';
      prevSigIdent = '';
      continue;
    }

    // Template literal início
    if (ch === '`') {
      tplStack.push('tpl');
      out += '`';
      i++;
      continue;
    }

    // Regex literal
    if (ch === '/' && canStartRegex()) {
      const end = skipRegex(source, i);
      out += source.slice(i, end);
      i = end;
      prevSigType = 'close';
      prevSigIdent = '';
      continue;
    }

    // Expressão aninhada em template literal
    if (tplStack.length > 0 && typeof tplStack[tplStack.length - 1] === 'number') {
      if (ch === '{') {
        tplStack[tplStack.length - 1]++;
        out += ch;
        i++;
        prevSigType = 'punct';
        continue;
      }
      if (ch === '}') {
        if (tplStack[tplStack.length - 1] === 0) {
          tplStack.pop();
        } else {
          tplStack[tplStack.length - 1]--;
        }
        out += ch;
        i++;
        prevSigType = 'punct';
        continue;
      }
    }

    // Identificadores e palavras-chave (possível import/export no topo)
    if (isIdentStart(ch)) {
      const id = readIdent(source, i);
      const isTopLevel =
        tplStack.length === 0 &&
        braceDepth === 0 &&
        parenDepth === 0 &&
        bracketDepth === 0 &&
        prevSigType !== 'dot';

      if (isTopLevel && id.name === 'import') {
        const nextPos = skipWsAndComments(source, id.end);
        // Ignora import() dinâmico ou import.meta
        if (source[nextPos] !== '(' && source[nextPos] !== '.') {
          const parsed = parseImportStatement(source, nextPos, moduleId, () => tempCounter++);
          out += parsed.code;
          i = parsed.end;
          prevSigType = 'punct';
          prevSigIdent = '';
          continue;
        }
      }

      if (isTopLevel && id.name === 'export') {
        const parsed = parseExportStatement(source, id.end, moduleId, localExports, () => tempCounter++);
        out += parsed.code;
        i = parsed.end;
        prevSigType = 'punct';
        prevSigIdent = '';
        continue;
      }

      out += id.name;
      i = id.end;
      prevSigType = 'ident';
      prevSigIdent = id.name;
      continue;
    }

    // Espaços
    if (isWhitespace(ch)) {
      out += ch;
      i++;
      continue;
    }

    // Números
    if (ch >= '0' && ch <= '9') {
      const start = i;
      i++;
      while (i < len && (isIdentPart(source[i]) || source[i] === '.')) i++;
      out += source.slice(start, i);
      prevSigType = 'number';
      prevSigIdent = '';
      continue;
    }

    // Delimitadores e pontuação
    if (ch === '{') braceDepth++;
    else if (ch === '}') braceDepth--;
    else if (ch === '(') parenDepth++;
    else if (ch === ')') parenDepth--;
    else if (ch === '[') bracketDepth++;
    else if (ch === ']') bracketDepth--;

    out += ch;
    i++;

    if (ch === '.') {
      prevSigType = 'dot';
    } else if (ch === ')' || ch === ']' || ch === '}') {
      prevSigType = 'close';
    } else {
      prevSigType = 'punct';
    }
    prevSigIdent = '';
  }

  if (localExports.length > 0) {
    out += '\n';
    for (const exp of localExports) {
      out += `__export(__exports, ${JSON.stringify(exp.exported)}, () => ${exp.local});\n`;
    }
  }

  return out;
}

function parseImportStatement(src, pos, moduleId, nextTmp) {
  let i = pos;

  // import './side-effect.js';
  if (src[i] === "'" || src[i] === '"') {
    const str = readStringLiteral(src, i);
    const resolved = resolveModuleId(moduleId, str.value);
    let end = skipWsAndComments(src, str.end);
    if (src[end] === ';') end++;
    return { code: `__require(${JSON.stringify(resolved)});`, end };
  }

  // Lê até a palavra-chave 'from' no nível 0
  let clauseStart = i;
  let inBraces = false;
  let fromPos = -1;

  while (i < src.length) {
    const ch = src[i];
    if (ch === '{') {
      inBraces = true;
      i++;
      continue;
    }
    if (ch === '}') {
      inBraces = false;
      i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '/') {
      i += 2;
      while (i < src.length && src[i] !== '\n') i++;
      continue;
    }
    if (ch === '/' && src[i + 1] === '*') {
      i += 2;
      while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) i++;
      i += 2;
      continue;
    }
    if (!inBraces && isIdentStart(ch)) {
      const id = readIdent(src, i);
      if (id.name === 'from') {
        fromPos = i;
        i = id.end;
        break;
      }
      i = id.end;
      continue;
    }
    i++;
  }

  if (fromPos === -1) {
    throw new Error(`Import malformado em ${moduleId} na posição ${pos}`);
  }

  const clause = src.slice(clauseStart, fromPos).trim();
  const strStart = skipWsAndComments(src, i);
  const str = readStringLiteral(src, strStart);
  if (!str) {
    throw new Error(`Esperado caminho de módulo após 'from' em ${moduleId}`);
  }
  const resolved = resolveModuleId(moduleId, str.value);
  let end = skipWsAndComments(src, str.end);
  if (src[end] === ';') end++;

  const reqExpr = `__require(${JSON.stringify(resolved)})`;
  const lines = [];

  // Analisa cláusula: default, * as ns, { ... }, ou default + { ... } / * as ns
  const braceIdx = clause.indexOf('{');
  const starIdx = clause.indexOf('*');

  if (braceIdx === 0) {
    const closeIdx = clause.lastIndexOf('}');
    const specs = parseNamedSpecifiers(clause.slice(1, closeIdx));
    const tmp = `__imp_${nextTmp()}`;
    lines.push(`const ${tmp} = ${reqExpr};`);
    if (specs.length > 0) {
      const destruct = specs
        .map((s) => (s.imported === s.local ? s.imported : `${s.imported}: ${s.local}`))
        .join(', ');
      lines.push(`const { ${destruct} } = ${tmp};`);
    }
  } else if (starIdx === 0) {
    const m = clause.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
    if (!m) throw new Error(`Namespace import inválido em ${moduleId}: ${clause}`);
    lines.push(`const ${m[1]} = ${reqExpr};`);
  } else if (braceIdx > 0 || starIdx > 0) {
    const commaIdx = clause.indexOf(',');
    const defaultName = clause.slice(0, commaIdx).trim();
    const rest = clause.slice(commaIdx + 1).trim();
    const tmp = `__imp_${nextTmp()}`;
    lines.push(`const ${tmp} = ${reqExpr};`);
    lines.push(`const ${defaultName} = ${tmp}.default;`);
    if (rest.startsWith('{')) {
      const specs = parseNamedSpecifiers(rest.slice(1, rest.lastIndexOf('}')));
      if (specs.length > 0) {
        const destruct = specs
          .map((s) => (s.imported === s.local ? s.imported : `${s.imported}: ${s.local}`))
          .join(', ');
        lines.push(`const { ${destruct} } = ${tmp};`);
      }
    } else if (rest.startsWith('*')) {
      const m = rest.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
      if (m) lines.push(`const ${m[1]} = ${tmp};`);
    }
  } else {
    lines.push(`const ${clause} = ${reqExpr}.default;`);
  }

  return { code: lines.join(' '), end };
}

function parseExportStatement(src, afterExportPos, moduleId, localExports, nextTmp) {
  let i = skipWsAndComments(src, afterExportPos);

  // export { ... } [from '...']
  if (src[i] === '{') {
    const closeIdx = src.indexOf('}', i + 1);
    if (closeIdx === -1) throw new Error(`Export block não fechado em ${moduleId}`);
    const specs = parseNamedSpecifiers(src.slice(i + 1, closeIdx));
    let afterBrace = skipWsAndComments(src, closeIdx + 1);
    const maybeFrom = readIdent(src, afterBrace);

    if (maybeFrom && maybeFrom.name === 'from') {
      const strStart = skipWsAndComments(src, maybeFrom.end);
      const str = readStringLiteral(src, strStart);
      const resolved = resolveModuleId(moduleId, str.value);
      let end = skipWsAndComments(src, str.end);
      if (src[end] === ';') end++;
      const tmp = `__reexp_${nextTmp()}`;
      const lines = [`const ${tmp} = __require(${JSON.stringify(resolved)});`];
      for (const s of specs) {
        lines.push(`__export(__exports, ${JSON.stringify(s.local)}, () => ${tmp}[${JSON.stringify(s.imported)}]);`);
      }
      return { code: lines.join(' '), end };
    }

    if (src[afterBrace] === ';') afterBrace++;
    for (const s of specs) {
      localExports.push({ exported: s.local, local: s.imported });
    }
    return { code: '', end: afterBrace };
  }

  // export * [as ns] from '...'
  if (src[i] === '*') {
    let cur = skipWsAndComments(src, i + 1);
    let alias = null;
    const maybeAs = readIdent(src, cur);
    if (maybeAs && maybeAs.name === 'as') {
      cur = skipWsAndComments(src, maybeAs.end);
      const nsId = readIdent(src, cur);
      alias = nsId.name;
      cur = skipWsAndComments(src, nsId.end);
    }
    const fromKw = readIdent(src, cur);
    if (!fromKw || fromKw.name !== 'from') {
      throw new Error(`Esperado 'from' após 'export *' em ${moduleId}`);
    }
    const strStart = skipWsAndComments(src, fromKw.end);
    const str = readStringLiteral(src, strStart);
    const resolved = resolveModuleId(moduleId, str.value);
    let end = skipWsAndComments(src, str.end);
    if (src[end] === ';') end++;
    const tmp = `__reexp_${nextTmp()}`;
    if (alias) {
      return {
        code: `const ${tmp} = __require(${JSON.stringify(resolved)}); __export(__exports, ${JSON.stringify(alias)}, () => ${tmp});`,
        end,
      };
    }
    return {
      code: `const ${tmp} = __require(${JSON.stringify(resolved)}); for (const __k of Object.keys(${tmp})) { if (__k !== 'default') __export(__exports, __k, () => ${tmp}[__k]); }`,
      end,
    };
  }

  const kw = readIdent(src, i);
  if (!kw) {
    throw new Error(`Declaração 'export' não reconhecida em ${moduleId} na posição ${i}`);
  }

  // export default ...
  if (kw.name === 'default') {
    const nextPos = skipWsAndComments(src, kw.end);
    const nextKw = readIdent(src, nextPos);
    if (nextKw && (nextKw.name === 'function' || nextKw.name === 'class')) {
      const namePos = skipWsAndComments(src, nextKw.end);
      const fnName = readIdent(src, namePos);
      if (fnName) {
        localExports.push({ exported: 'default', local: fnName.name });
        return { code: '', end: nextPos };
      }
    }
    if (nextKw && nextKw.name === 'async') {
      const afterAsync = skipWsAndComments(src, nextKw.end);
      const fnKw = readIdent(src, afterAsync);
      if (fnKw && fnKw.name === 'function') {
        const namePos = skipWsAndComments(src, fnKw.end);
        const fnName = readIdent(src, namePos);
        if (fnName) {
          localExports.push({ exported: 'default', local: fnName.name });
          return { code: '', end: nextPos };
        }
      }
    }
    const tmp = `__default_export_${nextTmp()}`;
    localExports.push({ exported: 'default', local: tmp });
    return { code: `const ${tmp} = `, end: nextPos };
  }

  // export async function name(...)
  if (kw.name === 'async') {
    const afterAsync = skipWsAndComments(src, kw.end);
    const fnKw = readIdent(src, afterAsync);
    if (fnKw && fnKw.name === 'function') {
      const namePos = skipWsAndComments(src, fnKw.end);
      const fnName = readIdent(src, namePos);
      if (fnName) {
        localExports.push({ exported: fnName.name, local: fnName.name });
      }
    }
    return { code: '', end: i };
  }

  // export function name(...) / export class Name
  if (kw.name === 'function' || kw.name === 'class') {
    const namePos = skipWsAndComments(src, kw.end);
    const declName = readIdent(src, namePos);
    if (declName) {
      localExports.push({ exported: declName.name, local: declName.name });
    }
    return { code: '', end: i };
  }

  // export const / let / var
  if (kw.name === 'const' || kw.name === 'let' || kw.name === 'var') {
    const names = extractBindingNamesFromPattern(src, kw.end);
    for (const name of names) {
      localExports.push({ exported: name, local: name });
    }
    return { code: '', end: i };
  }

  throw new Error(`Export não suportado (${kw.name}) em ${moduleId}`);
}

function buildStandalone() {
  if (!fs.existsSync(ENTRY_HTML)) {
    throw new Error(`Arquivo de entrada ausente: ${ENTRY_HTML}`);
  }
  if (!fs.existsSync(ENTRY_CSS)) {
    throw new Error(`Stylesheet ausente: ${ENTRY_CSS}`);
  }

  const missingModules = MODULE_ORDER.filter((rel) => !fs.existsSync(path.join(ROOT_DIR, rel)));
  if (missingModules.length > 0) {
    throw new Error(`Módulos JS ausentes para o build:\n  - ${missingModules.join('\n  - ')}`);
  }

  const html = fs.readFileSync(ENTRY_HTML, 'utf8');
  const css = fs.readFileSync(ENTRY_CSS, 'utf8');

  const moduleEntries = MODULE_ORDER.map((relPath) => {
    const absPath = path.join(ROOT_DIR, relPath);
    const raw = fs.readFileSync(absPath, 'utf8');
    const transformed = transformEsmModule(raw, relPath);
    return `  __modules[${JSON.stringify(relPath)}] = function (__exports, __require, __export) {\n${transformed}\n  };`;
  });

  const bundledJs = [
    '(function () {',
    "  'use strict';",
    '  const __modules = Object.create(null);',
    '  const __cache = Object.create(null);',
    '  function __export(exportsObj, name, getter) {',
    '    Object.defineProperty(exportsObj, name, {',
    '      enumerable: true,',
    '      configurable: true,',
    '      get: getter,',
    '    });',
    '  }',
    '  function __require(id) {',
    '    if (__cache[id]) return __cache[id];',
    '    const factory = __modules[id];',
    '    if (!factory) {',
    "      throw new Error('Módulo não encontrado no bundle standalone: ' + id);",
    '    }',
    '    const exportsObj = Object.create(null);',
    '    __cache[id] = exportsObj;',
    '    factory(exportsObj, __require, __export);',
    '    return exportsObj;',
    '  }',
    '',
    moduleEntries.join('\n\n'),
    '',
    "  __require('src/ui/app.js');",
    '})();',
  ].join('\n');

  // Valida sintaxe JS do bundle antes de gravar o HTML
  try {
    // eslint-disable-next-line no-new-func
    new Function(bundledJs);
  } catch (err) {
    throw new Error(`Falha de sintaxe no JS empacotado: ${err.message}`);
  }

  // Escapa </script> dentro de strings/comentários para segurança no HTML inline
  const safeBundledJs = bundledJs.replace(/<\/script/gi, '<\\/script');
  const safeCss = css.replace(/<\/style/gi, '<\\/style');

  const cssLinkRe = /<link\s+[^>]*href=["']\.\/src\/ui\/styles\.css["'][^>]*\/?>/i;
  const appScriptRe = /<script\s+[^>]*src=["']\.\/src\/ui\/app\.js["'][^>]*>\s*<\/script>/i;

  if (!cssLinkRe.test(html)) {
    throw new Error('Tag <link href="./src/ui/styles.css"> não encontrada em index.html');
  }
  if (!appScriptRe.test(html)) {
    throw new Error('Tag <script type="module" src="./src/ui/app.js"></script> não encontrada em index.html');
  }

  const standaloneHtml = html
    .replace(cssLinkRe, () => `<style>\n${safeCss}\n  </style>`)
    .replace(appScriptRe, () => `<script>\n${safeBundledJs}\n  </script>`);

  // Verificações obrigatórias de autocontenção (SPEC.md Seção 9)
  if (/<script\b[^>]*\bsrc\s*=/i.test(standaloneHtml)) {
    throw new Error('Verificação falhou: o HTML final ainda contém <script src=...>');
  }
  const linkTags = standaloneHtml.match(/<link\b[^>]*>/gi) || [];
  for (const tag of linkTags) {
    const isInlineIcon =
      /\brel\s*=\s*["']icon["']/i.test(tag) &&
      /\bhref\s*=\s*["']data:/i.test(tag);
    if (!isInlineIcon && /\bhref\s*=/i.test(tag)) {
      throw new Error(`Verificação falhou: o HTML final contém <link href=...> externo: ${tag}`);
    }
  }

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(OUT_HTML, standaloneHtml, 'utf8');

  const kb = (Buffer.byteLength(standaloneHtml, 'utf8') / 1024).toFixed(1);
  console.log(`[build-standalone] OK -> ${path.relative(ROOT_DIR, OUT_HTML)} (${kb} KB, ${MODULE_ORDER.length} módulos embutidos, sintaxe JS validada).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  try {
    buildStandalone();
  } catch (err) {
    console.error(`[build-standalone] ERRO: ${err.message}`);
    process.exitCode = 1;
  }
}
