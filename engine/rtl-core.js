/**
 * Antigravity Persian RTL & Bidirectional Text Engine
 *
 * Works in three modes:
 * 1. Injected Electron client payload (with __FONT_BASE64__ and __RTL_CONFIG__ replaced)
 * 2. Browser <script> (e.g. test/preview.html)
 * 3. Node.js CommonJS module (for unit testing pure functions)
 */
(function (root) {
  'use strict';

  const LRI = '\u2066';
  const PDI = '\u2069';
  const STRIP_BIDI_RE = /[\u2066-\u2069]/g;
  const ZERO_WIDTH_RE = /[\u200B-\u200F\uFEFF]/g;

  // Persian/Arabic letters (intentionally excludes Persian/Arabic digits U+06F0-06F9, U+0660-0669)
  const PERSIAN_LETTER_RE =
    /[\u0600-\u06EF\u06FA-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
  const LATIN_RE = /[A-Za-z]/;
  const DIGIT_RE = /[0-9\u06F0-\u06F9\u0660-\u0669]/;
  const ISOLATE_TRIGGER_RE =
    /[A-Za-z0-9\u06F0-\u06F9\u0660-\u0669$€£¥%+\-./\\@#]/;
  const SAFE_FONT_RE = /^[\p{L}\p{N} ._-]{1,64}$/u;

  const DEFAULT_CONFIG = Object.freeze({
    enabled: true,
    mode: 'full', // 'full' | 'smart'
    smartBidi: true,
    faFont: '',
    fontSize: '',
    lineHeight: '1.7',
  });

  function sanitizeConfig(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const out = { ...DEFAULT_CONFIG };
    if (typeof src.enabled === 'boolean') out.enabled = src.enabled;
    if (src.mode === 'smart' || src.mode === 'full') out.mode = src.mode;
    if (typeof src.smartBidi === 'boolean') out.smartBidi = src.smartBidi;
    if (typeof src.faFont === 'string' && SAFE_FONT_RE.test(src.faFont.trim())) {
      out.faFont = src.faFont.trim();
    }
    if (typeof src.fontSize === 'string' && src.fontSize.trim() !== '') {
      const n = Number(src.fontSize);
      if (Number.isFinite(n) && n >= 12 && n <= 24) {
        out.fontSize = String(Math.round(n));
      }
    }
    if (typeof src.lineHeight === 'string' && src.lineHeight.trim() !== '') {
      const n = Number(src.lineHeight);
      if (Number.isFinite(n) && n >= 1.2 && n <= 2.4) {
        out.lineHeight = n.toFixed(1).replace(/\.0$/, '');
        if (!out.lineHeight.includes('.')) out.lineHeight += '.0';
      }
    }
    return out;
  }

  function stripBidiIsolates(text) {
    if (typeof text !== 'string' || text.length === 0) return text;
    return text.replace(STRIP_BIDI_RE, '');
  }

  function hasPersian(text) {
    if (typeof text !== 'string' || text.length === 0) return false;
    return PERSIAN_LETTER_RE.test(text);
  }

  function isPersianChar(ch) {
    return ch !== undefined && PERSIAN_LETTER_RE.test(ch);
  }

  function isLatinChar(ch) {
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
  }

  function isDigitChar(ch) {
    if (!ch) return false;
    const code = ch.charCodeAt(0);
    return (
      (code >= 48 && code <= 57) ||
      (code >= 0x06f0 && code <= 0x06f9) ||
      (code >= 0x0660 && code <= 0x0669)
    );
  }

  function isSpaceChar(ch) {
    return ch === ' ' || ch === '\t';
  }

  function isBoundaryBefore(ch) {
    if (!ch) return true;
    if (isSpaceChar(ch) || ch === '\n' || ch === '\r') return true;
    return '([{\'"`«=:،؛!؟'.includes(ch);
  }

  const ALERT_TITLE_RE = /^(?:NOTE|TIP|IMPORTANT|WARNING|CAUTION)$/i;

  /**
   * Determines block direction ('rtl' | 'ltr' | null) for prose content.
   */
  function detectBlockDir(text, opts) {
    const o = opts || {};
    const mode = o.mode === 'smart' ? 'smart' : 'full';
    const inChatContainer = Boolean(o.inChatContainer);
    const inPersianContext = Boolean(o.inPersianContext);
    const isThinking = Boolean(o.isThinking);
    const isAlertTitle = Boolean(o.isAlertTitle);

    const cleaned = stripBidiIsolates(String(text || ''))
      .replace(ZERO_WIDTH_RE, '')
      .trim();

    if (isThinking) {
      return hasPersian(cleaned) ? 'rtl' : 'ltr';
    }

    const persian = hasPersian(cleaned);

    if (mode === 'full') {
      if (inChatContainer) return 'rtl';
      if (persian) return 'rtl';
      return inPersianContext ? 'rtl' : null;
    }

    // 'smart' mode: any block containing Persian text becomes RTL,
    // even if it begins with English words, numbers, or inline code.
    if (persian) return 'rtl';
    if (cleaned.length === 0) {
      return inPersianContext ? 'rtl' : null;
    }
    if (inPersianContext && (isAlertTitle || ALERT_TITLE_RE.test(cleaned))) {
      return 'rtl';
    }
    if (inPersianContext && !LATIN_RE.test(cleaned)) {
      return 'rtl';
    }
    if (LATIN_RE.test(cleaned)) {
      return 'ltr';
    }
    return inChatContainer ? 'ltr' : null;
  }

  // Matches balanced (...), [...], {...} starting at `openIdx` only when
  // the interior contains zero Persian letters and at least one Latin/digit char.
  function matchBalancedAsciiGroup(text, openIdx) {
    const openCh = text[openIdx];
    const closeCh = openCh === '(' ? ')' : openCh === '[' ? ']' : '}';
    let depth = 0;
    let hasTech = false;

    for (let j = openIdx; j < text.length; j++) {
      const ch = text[j];
      if (ch === '\n' || ch === '\r') return -1;
      if (isPersianChar(ch)) return -1;
      if (ch === openCh) {
        depth++;
      } else if (ch === closeCh) {
        depth--;
        if (depth === 0) {
          return hasTech ? j + 1 : -1;
        }
      } else if (isLatinChar(ch) || isDigitChar(ch)) {
        hasTech = true;
      }
    }
    return -1;
  }

  // Matches <T> or <string, number> immediately after an identifier
  function matchGenericGroup(text, openIdx) {
    if (text[openIdx] !== '<') return -1;
    let hasTech = false;
    let depth = 0;
    for (let j = openIdx; j < text.length; j++) {
      const ch = text[j];
      if (ch === '\n' || ch === '\r' || isPersianChar(ch)) return -1;
      if (ch === '<') {
        depth++;
      } else if (ch === '>') {
        depth--;
        if (depth === 0) return hasTech ? j + 1 : -1;
      } else if (isLatinChar(ch) || isDigitChar(ch)) {
        hasTech = true;
      } else if (!'._, ?&|[]'.includes(ch)) {
        return -1;
      }
    }
    return -1;
  }

  function isTechInlineChar(ch) {
    if (isLatinChar(ch) || isDigitChar(ch)) return true;
    return '._/\\:@#$€£¥%&*+=~^|-'.includes(ch);
  }

  const URL_RE =
    /^(?:https?|ftp|wss?|file):\/\/[^\s\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]+/i;
  const WIN_PATH_RE =
    /^(?:[A-Za-z]:\\|\\\\)[^\s\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]*/;
  const UNIX_PATH_RE =
    /^(?:~\/|\.\.?\/|\/(?=[A-Za-z0-9._-]))[^\s\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]*/;
  const CLI_FLAG_RE =
    /^(?:--[A-Za-z0-9][A-Za-z0-9_-]*(?:=[^\s\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]*)?|-[A-Za-z]{1,8}(?=$|[\s.,;:!?()[\]{}'"`،؛]))/;
  const DOT_TECH_RE = /^\.[A-Za-z][A-Za-z0-9._-]*/;
  const HANDLE_RE = /^@[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*/;
  const ISSUE_REF_RE =
    /^#(?:[0-9]+|[A-Fa-f0-9]{3,8})(?=$|[\s.,;:!?()[\]{}'"`،؛])/;
  const SIGNED_NUM_RE =
    /^[+-][0-9\u06F0-\u06F9\u0660-\u0669]+(?:[.,][0-9\u06F0-\u06F9\u0660-\u0669]+)*(?:[A-Za-z%$€£¥]+)?/;
  const CURRENCY_LEAD_RE =
    /^[$€£¥%][0-9\u06F0-\u06F9\u0660-\u0669]+(?:[.,][0-9\u06F0-\u06F9\u0660-\u0669]+)*(?:[A-Za-z%]+)?/;
  const DIGIT_RUN_RE =
    /^[0-9\u06F0-\u06F9\u0660-\u0669]+(?:[.,][0-9\u06F0-\u06F9\u0660-\u0669]+)*(?:\.\.(?=[0-9\u06F0-\u06F9\u0660-\u0669]))?/;
  const BRIDGE_OP_RE =
    /^(?:&{1,2}|\|{1,2}|->|=>|<=|>=|!=|===?|[-+/=×*])[ \t]+/;

  function canBridgeTarget(text, pos) {
    if (pos >= text.length) return false;
    const slice = text.slice(pos);
    const ch = text[pos];
    if (isLatinChar(ch)) return true;
    if (DOT_TECH_RE.test(slice)) return true;
    if (CLI_FLAG_RE.test(slice)) return true;
    if (HANDLE_RE.test(slice)) return true;
    if (SIGNED_NUM_RE.test(slice) || CURRENCY_LEAD_RE.test(slice)) return true;
    if (isDigitChar(ch)) {
      // Avoid merging a numbered list item ("1. main.js") when followed by non-decimal dot + space
      const m = slice.match(/^[0-9\u06F0-\u06F9\u0660-\u0669]+\.(?=[ \t]|$)/);
      if (m) return false;
      return true;
    }
    if (ch === '(' || ch === '[' || ch === '{') {
      return matchBalancedAsciiGroup(text, pos) !== -1;
    }
    return false;
  }

  function extendTokenEnd(text, start, initialEnd, allowLeadingQuote) {
    let pos = initialEnd;

    while (pos < text.length) {
      const ch = text[pos];
      if (ch === '\n' || ch === '\r' || isPersianChar(ch)) break;

      if (ch === '(' || ch === '[' || ch === '{') {
        const groupEnd = matchBalancedAsciiGroup(text, pos);
        if (groupEnd === -1) break;
        pos = groupEnd;
        continue;
      }

      if (ch === '<' && pos > start && isLatinChar(text[pos - 1])) {
        const genEnd = matchGenericGroup(text, pos);
        if (genEnd !== -1) {
          pos = genEnd;
          continue;
        }
      }

      if (ch === ')' || ch === ']' || ch === '}') break;

      if (isTechInlineChar(ch)) {
        pos++;
        continue;
      }

      // Single-quoted or backticked argument inside an English message (e.g. reading 'x')
      if (ch === '\'' || ch === '"') {
        if (
          pos + 1 < text.length &&
          (isLatinChar(text[pos + 1]) || isDigitChar(text[pos + 1]))
        ) {
          pos++;
          continue;
        }
        if (allowLeadingQuote && pos > start) {
          // Closing quote for an already-opened quote inside current span
          const seg = text.slice(start, pos);
          const count = seg.split(ch).length - 1;
          if (count % 2 === 1) {
            pos++;
            continue;
          }
        }
        break;
      }

      if (isSpaceChar(ch)) {
        // Don't bridge if current span is a bare numbered list marker like "1."
        const cur = text.slice(start, pos);
        if (/^[0-9\u06F0-\u06F9\u0660-\u0669]+\.$/.test(cur)) break;

        let wsEnd = pos;
        while (wsEnd < text.length && isSpaceChar(text[wsEnd])) wsEnd++;
        if (wsEnd >= text.length) break;

        if (canBridgeTarget(text, wsEnd)) {
          pos = wsEnd;
          continue;
        }

        const opMatch = text.slice(wsEnd).match(BRIDGE_OP_RE);
        if (opMatch && canBridgeTarget(text, wsEnd + opMatch[0].length)) {
          pos = wsEnd + opMatch[0].length;
          continue;
        }
        break;
      }

      break;
    }

    return pos;
  }

  /**
   * Trims unmatched closing brackets and trailing prose punctuation while
   * preserving C++, C#, percentages, currencies, matched brackets, and path slashes.
   */
  function trimSpan(raw) {
    let s = raw;

    // 1. Truncate before any unmatched closing bracket ), ], }
    let p = 0;
    let b = 0;
    let c = 0;
    for (let j = 0; j < s.length; j++) {
      const ch = s[j];
      if (ch === '(') p++;
      else if (ch === ')') {
        if (p === 0) {
          s = s.slice(0, j);
          break;
        }
        p--;
      } else if (ch === '[') b++;
      else if (ch === ']') {
        if (b === 0) {
          s = s.slice(0, j);
          break;
        }
        b--;
      } else if (ch === '{') c++;
      else if (ch === '}') {
        if (c === 0) {
          s = s.slice(0, j);
          break;
        }
        c--;
      }
    }

    // 2. If an opener inside the span was never closed (e.g. malformed URL), strip from earliest unclosed opener
    if (p > 0 || b > 0 || c > 0) {
      const stack = [];
      for (let j = 0; j < s.length; j++) {
        const ch = s[j];
        if (ch === '(' || ch === '[' || ch === '{') stack.push([ch, j]);
        else if (ch === ')' || ch === ']' || ch === '}') stack.pop();
      }
      if (stack.length > 0) {
        s = s.slice(0, stack[0][1]);
      }
    }

    // 3. Iteratively trim trailing prose punctuation
    while (s.length > 0) {
      const last = s[s.length - 1];
      if (isSpaceChar(last)) {
        s = s.slice(0, -1);
        continue;
      }
      if (',;:!?،؛؟.'.includes(last)) {
        s = s.slice(0, -1);
        continue;
      }
      if (last === '\'' || last === '"') {
        const count = s.split(last).length - 1;
        if (count % 2 === 1) {
          s = s.slice(0, -1);
          continue;
        }
        break;
      }
      if (last === '/' || last === '\\') {
        // Keep trailing slash only if an earlier slash exists (e.g. /usr/local/ or C:\Windows\)
        const earlier = s.slice(0, -1);
        if (earlier.includes(last)) break;
        s = earlier;
        continue;
      }
      if (last === '-' || last === '=') {
        s = s.slice(0, -1);
        continue;
      }
      if (last === '>' && !s.includes('<')) {
        s = s.slice(0, -1);
        continue;
      }
      if (last === '+' && (s.length < 2 || s[s.length - 2] !== '+')) {
        // Keep single + only if preceded by single Latin grade like A+; drop dangling "foo +"
        if (s.length >= 2 && isSpaceChar(s[s.length - 2])) {
          s = s.slice(0, -1);
          continue;
        }
      }
      break;
    }

    return s;
  }

  function shouldIsolateSpan(s) {
    if (!s || s.length === 0) return false;
    if (LATIN_RE.test(s)) return true;
    if (/[+\-$€£¥%/:]/.test(s)) return true;
    if (/#(?:[0-9]|[A-Fa-f0-9]{3})/.test(s)) return true;
    if ((s.match(/\./g) || []).length >= 2) return true;
    return false;
  }

  /**
   * Wraps LTR / technical / numeric-bidi runs inside an RTL text string in
   * Unicode LRI (U+2066) ... PDI (U+2069) markers idempotently.
   */
  function isolateMixedBidi(input) {
    if (typeof input !== 'string' || input.length === 0) return input;
    const clean = stripBidiIsolates(input);
    if (!ISOLATE_TRIGGER_RE.test(clean)) return clean;

    let out = '';
    let i = 0;

    while (i < clean.length) {
      const ch = clean[i];
      const prev = i > 0 ? clean[i - 1] : '';
      const slice = clean.slice(i);
      let rawEnd = -1;
      let isAtomicUrl = false;

      if (isLatinChar(ch)) {
        const urlM = slice.match(URL_RE);
        if (urlM) {
          rawEnd = i + urlM[0].length;
          isAtomicUrl = true;
        } else {
          const winM = slice.match(WIN_PATH_RE);
          if (winM) {
            rawEnd = extendTokenEnd(clean, i, i + winM[0].length, true);
          } else {
            rawEnd = extendTokenEnd(clean, i, i + 1, true);
          }
        }
      } else if (ch === '\\' && slice.startsWith('\\\\') && isBoundaryBefore(prev)) {
        const uncM = slice.match(WIN_PATH_RE);
        if (uncM) rawEnd = extendTokenEnd(clean, i, i + uncM[0].length, true);
      } else if (isBoundaryBefore(prev)) {
        let m = null;
        if (ch === '/' || ch === '~' || ch === '.') {
          if ((m = slice.match(UNIX_PATH_RE))) {
            rawEnd = extendTokenEnd(clean, i, i + m[0].length, true);
          } else if (ch === '.' && (m = slice.match(DOT_TECH_RE))) {
            rawEnd = extendTokenEnd(clean, i, i + m[0].length, true);
          }
        } else if (ch === '-') {
          if ((m = slice.match(SIGNED_NUM_RE)) || (m = slice.match(CLI_FLAG_RE))) {
            rawEnd = extendTokenEnd(clean, i, i + m[0].length, true);
          }
        } else if (ch === '+') {
          if ((m = slice.match(SIGNED_NUM_RE))) {
            rawEnd = extendTokenEnd(clean, i, i + m[0].length, true);
          }
        } else if (ch === '@') {
          if ((m = slice.match(HANDLE_RE))) {
            rawEnd = extendTokenEnd(clean, i, i + m[0].length, true);
          }
        } else if (ch === '#') {
          if ((m = slice.match(ISSUE_REF_RE))) {
            rawEnd = i + m[0].length;
          }
        } else if ('$€£¥%'.includes(ch)) {
          if ((m = slice.match(CURRENCY_LEAD_RE))) {
            rawEnd = extendTokenEnd(clean, i, i + m[0].length, true);
          }
        } else if (isDigitChar(ch)) {
          if ((m = slice.match(DIGIT_RUN_RE))) {
            rawEnd = extendTokenEnd(clean, i, i + m[0].length, true);
          }
        }
      }

      if (rawEnd > i) {
        const candidate = clean.slice(i, rawEnd);
        const trimmed = trimSpan(candidate);
        if (trimmed.length > 0 && shouldIsolateSpan(trimmed)) {
          out += LRI + trimmed + PDI;
          // Preserve whatever trailing characters were trimmed
          i += trimmed.length;
          continue;
        }
        // Advance past the trimmed/unisolated token safely without splitting inside digits/latin
        if (isAtomicUrl) {
          out += candidate;
          i = rawEnd;
          continue;
        }
        if (trimmed.length > 0) {
          out += trimmed;
          i += trimmed.length;
          continue;
        }
      }

      out += ch;
      i++;
    }

    return out;
  }

  const PERSIAN_UNICODE_RANGE =
    'U+0600-06FF, U+0750-077F, U+08A0-08FF, U+FB50-FDFF, U+FE70-FEFF, U+200C-200F, U+00AB, U+00BB';

  function buildCss(rawConfig, fontBase64) {
    const cfg = sanitizeConfig(rawConfig);
    if (!cfg.enabled) return '';

    const woffFallback = fontBase64
      ? `,\n                 url('data:font/woff2;base64,${fontBase64}') format('woff2')`
      : '';

    let userFontFace = '';
    let faStack = `'AgPersianFont'`;
    if (cfg.faFont) {
      const safe = cfg.faFont.replace(/['\\]/g, '');
      const base = safe.replace(/[-\s]?Regular$/i, '');
      faStack = `'UserAgPersianFont', 'AgPersianFont'`;
      userFontFace = `
        @font-face {
          font-family: 'UserAgPersianFont';
          src: local('${safe}'), local('${base}');
          font-weight: 400;
          font-display: swap;
          unicode-range: ${PERSIAN_UNICODE_RANGE};
        }
        @font-face {
          font-family: 'UserAgPersianFont';
          src: local('${base} Bold'), local('${base}-Bold'), local('${base}Bold');
          font-weight: 700;
          font-display: swap;
          unicode-range: ${PERSIAN_UNICODE_RANGE};
        }
      `;
    }

    const fontStack = `${faStack}, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"`;
    const fontSizeRule = cfg.fontSize
      ? `.prose, .markdown-body, .rendered-markdown, .leading-relaxed, [data-testid="chat-message"], [data-testid="conversation-view"] p, [data-testid="conversation-view"] li, [contenteditable="true"], [contenteditable="true"] p { font-size: ${cfg.fontSize}px !important; }`
      : '';

    return `
      ${userFontFace}
      @font-face {
        font-family: 'AgPersianFont';
        src: local('Vazirmatn'), local('Vazirmatn UI'), local('Vazirmatn Variable'), local('Vazir')${woffFallback};
        font-weight: 100 900;
        font-display: swap;
        unicode-range: ${PERSIAN_UNICODE_RANGE};
      }

      :root {
        --vscode-chat-font-family: ${fontStack};
      }

      [data-ag-dir="rtl"],
      [data-ag-dir="rtl"] *:not(.codicon):not([class*="codicon-"]):not(.google-symbols):not(.material-symbols-outlined):not(.material-symbols-rounded):not(.material-icons):not(pre):not(code):not(kbd):not(samp):not(var):not(.monaco-editor):not(.monaco-editor *):not(.xterm):not(.xterm *):not(.katex):not(.katex *):not(mjx-container):not(mjx-container *):not(math):not(math *):not(.mermaid):not(.mermaid *),
      .prose, .markdown-body, .rendered-markdown, .leading-relaxed,
      [data-testid="conversation-view"], [data-testid="chat-message"],
      [data-testid="user-input-step"], [data-testid="user-message-bubble"], [contenteditable="true"],
      textarea[data-testid="ask-question-writein"], label[for^="ask-opt-"] {
        font-family: ${fontStack} !important;
      }

      /* Apply Persian font to any UI element containing Persian text (unicode-range restricts to Persian glyphs only) */
      [data-ag-fa="1"]:not(.codicon):not([class*="codicon-"]):not(.google-symbols):not(.material-symbols-outlined):not(.material-symbols-rounded):not(.material-icons):not(pre):not(code):not(kbd):not(samp):not(var):not(.monaco-editor):not(.monaco-editor *):not(.xterm):not(.xterm *):not(.katex):not(.katex *):not(mjx-container):not(mjx-container *):not(math):not(math *):not(.mermaid):not(.mermaid *),
      [data-ag-fa="1"]::placeholder {
        font-family: ${faStack}, var(--ag-orig-font, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif), "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji" !important;
      }

      ${fontSizeRule}

      /* Explicit block direction with isolate (never plaintext when dir is explicit) */
      [data-ag-dir="rtl"] {
        direction: rtl !important;
        text-align: right !important;
        unicode-bidi: isolate !important;
      }

      [data-ag-dir="ltr"] {
        direction: ltr !important;
        text-align: left !important;
        unicode-bidi: isolate !important;
      }

      /* Align RTL user message bubbles and their timestamp/action rows to the right edge */
      [data-testid="user-input-step"][data-ag-dir="rtl"],
      [data-testid="user-message-bubble"][data-ag-dir="rtl"],
      [data-ag-bubble-rtl="1"] {
        direction: rtl !important;
        text-align: right !important;
        margin-left: auto !important;
        margin-right: 0 !important;
      }

      [data-ag-user-wrap="col"] {
        direction: rtl !important;
        align-items: flex-start !important;
      }

      [data-ag-user-wrap="row"] {
        direction: rtl !important;
        justify-content: flex-start !important;
      }

      [data-ag-user-wrap="grid"] {
        direction: rtl !important;
        justify-items: start !important;
      }

      [data-ag-user-wrap="block"] {
        direction: rtl !important;
        text-align: right !important;
      }

      [data-ag-user-actions="1"] {
        direction: rtl !important;
        justify-content: flex-start !important;
        margin-left: auto !important;
        margin-right: 0 !important;
      }

      /* Readable line-height for Persian prose without distorting headings/buttons */
      [data-ag-dir="rtl"] p,
      [data-ag-dir="rtl"] li,
      [data-ag-dir="rtl"] blockquote,
      [data-ag-dir="rtl"] td,
      [data-ag-dir="rtl"] th,
      [data-ag-dir="rtl"] dd,
      [data-ag-dir="rtl"] dt,
      p[data-ag-dir="rtl"],
      li[data-ag-dir="rtl"],
      blockquote[data-ag-dir="rtl"],
      label[for^="ask-opt-"][data-ag-dir="rtl"],
      [contenteditable="true"][data-ag-dir="rtl"] p,
      textarea[data-testid="ask-question-writein"][data-ag-dir="rtl"] {
        line-height: ${cfg.lineHeight} !important;
      }

      /* Inline technical isolation (MUST stay unicode-bidi: isolate, never normal) */
      :not(pre) > code,
      kbd,
      samp,
      var,
      [data-ag-bidi="iso-ltr"] {
        direction: ltr !important;
        unicode-bidi: isolate !important;
      }

      /* Strict LTR protection for code blocks, Monaco, terminals, math, and diagrams */
      pre:not([data-ag-dir="rtl"]),
      pre:not([data-ag-dir="rtl"]) code,
      .monaco-editor,
      .monaco-diff-editor,
      .part.terminal,
      .terminal,
      .terminal-wrapper,
      .xterm,
      .katex,
      .katex-display,
      mjx-container,
      math,
      .math,
      .math-inline,
      .math-block,
      .mermaid {
        direction: ltr !important;
        text-align: left !important;
        unicode-bidi: isolate !important;
      }

      pre:not([data-ag-dir="rtl"]) *,
      .monaco-editor *,
      .monaco-diff-editor *,
      .xterm *,
      .katex *,
      mjx-container *,
      math *,
      .mermaid * {
        direction: ltr !important;
        unicode-bidi: normal !important;
      }

      /* Prevent wide KaTeX/Math equations from overflowing or clipping */
      .katex:not(.katex-display *),
      .math-inline,
      math {
        text-align: left !important;
      }
      .katex:not(.katex-display *) {
        display: inline-block !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
        vertical-align: middle !important;
      }
      .katex-display,
      .math-block,
      mjx-container[display="true"] {
        display: block !important;
        text-align: center !important;
        max-width: 100% !important;
        overflow-x: auto !important;
        overflow-y: hidden !important;
        box-sizing: border-box !important;
        padding: 4px 0 !important;
      }
      .katex-display > .katex {
        display: inline-block !important;
        text-align: initial !important;
        max-width: none !important;
      }
      .katex-display::-webkit-scrollbar,
      .katex::-webkit-scrollbar,
      .math-block::-webkit-scrollbar,
      mjx-container::-webkit-scrollbar {
        height: 6px !important;
      }
      .katex-display::-webkit-scrollbar-thumb,
      .katex::-webkit-scrollbar-thumb,
      .math-block::-webkit-scrollbar-thumb,
      mjx-container::-webkit-scrollbar-thumb {
        background: rgba(255, 255, 255, 0.25) !important;
        border-radius: 3px !important;
      }

      /* RTL support for markdown/plaintext code blocks & rendered previews with Persian content */
      pre[data-ag-dir="rtl"],
      pre[data-ag-dir="rtl"] .code-block,
      pre[data-ag-dir="rtl"] .code-line,
      pre[data-ag-dir="rtl"] .line-content,
      pre[data-ag-dir="rtl"] code,
      [data-testid="markdown-code-block-preview"][data-ag-dir="rtl"] {
        direction: rtl !important;
        text-align: right !important;
        unicode-bidi: isolate !important;
      }

      pre, code, kbd, samp, var {
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace !important;
      }

      /* RTL lists, nested lists, task lists, blockquotes, and tables */
      [data-ag-dir="rtl"] ul,
      [data-ag-dir="rtl"] ol,
      ul[data-ag-dir="rtl"],
      ol[data-ag-dir="rtl"] {
        direction: rtl !important;
        text-align: right !important;
        padding-left: 0 !important;
        padding-right: 1.5em !important;
      }

      [data-ag-dir="rtl"] ul.contains-task-list,
      [data-ag-dir="rtl"] ol.contains-task-list,
      ul.contains-task-list[data-ag-dir="rtl"],
      ol.contains-task-list[data-ag-dir="rtl"] {
        padding-right: 0 !important;
      }

      [data-ag-dir="rtl"] blockquote,
      blockquote[data-ag-dir="rtl"],
      [data-ag-dir="rtl"] .markdown-alert,
      .markdown-alert[data-ag-dir="rtl"] {
        direction: rtl !important;
        text-align: right !important;
        border-left: none !important;
        border-right: 3px solid currentColor !important;
        padding-left: 0 !important;
        padding-right: 1em !important;
      }

      [data-ag-dir="rtl"] .markdown-alert-title,
      .markdown-alert[data-ag-dir="rtl"] .markdown-alert-title,
      blockquote[data-ag-dir="rtl"] [data-ag-dir="rtl"] {
        direction: rtl !important;
        text-align: right !important;
        justify-content: flex-start !important;
      }

      /* Antigravity .md-table-host / .md-table-bleed RTL column alignment fix */
      .md-table-host:has(table[data-ag-dir="rtl"]),
      [data-ag-dir="rtl"] .md-table-host,
      .md-table-bleed:has(table[data-ag-dir="rtl"]) .md-table-host[data-width-mode='column'],
      .md-table-bleed:has(table[data-ag-dir="rtl"]) .md-table-host[data-width-mode='full'],
      [data-ag-dir="rtl"] .md-table-bleed .md-table-host[data-width-mode='column'],
      [data-ag-dir="rtl"] .md-table-bleed .md-table-host[data-width-mode='full'],
      .md-table-bleed .md-table-host[data-ag-table-wrap="1"] {
        direction: rtl !important;
        text-align: right !important;
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
        margin-inline-start: 0 !important;
        margin-inline-end: 0 !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        inset: auto !important;
        left: auto !important;
        right: auto !important;
        transform: none !important;
        overflow-x: auto !important;
        box-sizing: border-box !important;
      }

      [data-ag-table-wrap="1"] {
        direction: rtl !important;
        width: 100% !important;
        max-width: 100% !important;
        min-width: 0 !important;
        margin-inline-start: 0 !important;
        margin-inline-end: 0 !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        inset: auto !important;
        left: auto !important;
        right: auto !important;
        transform: none !important;
        float: none !important;
        overflow-x: auto !important;
        box-sizing: border-box !important;
      }

      [data-ag-dir="rtl"] table,
      table[data-ag-dir="rtl"],
      .md-table-host table[data-ag-dir="rtl"],
      [data-ag-dir="rtl"] .md-table-host table {
        direction: rtl !important;
        text-align: right !important;
        unicode-bidi: isolate !important;
        width: 100% !important;
        max-width: 100% !important;
        margin-inline-start: 0 !important;
        margin-inline-end: 0 !important;
        margin-left: 0 !important;
        margin-right: 0 !important;
        inset: auto !important;
        left: auto !important;
        right: auto !important;
        transform: none !important;
        float: none !important;
        table-layout: auto !important;
      }

      [data-ag-table-wrap="1"] > table,
      [data-ag-table-wrap="1"] table {
        max-width: none !important;
        min-width: 100% !important;
        width: 100% !important;
      }

      [data-ag-dir="rtl"] th,
      [data-ag-dir="rtl"] td,
      th[data-ag-dir="rtl"],
      td[data-ag-dir="rtl"],
      .md-table-host table[data-ag-dir="rtl"] th,
      .md-table-host table[data-ag-dir="rtl"] td,
      [data-ag-table-wrap="1"] th,
      [data-ag-table-wrap="1"] td {
        text-align: right !important;
        font-variant-numeric: tabular-nums;
        overflow-wrap: break-word;
      }

      /* Smart auto-direction for sidebar items & truncated titles (handled via data-ag-dir) */
      [role="navigation"][aria-label="Sidebar"] [data-ag-dir="rtl"],
      .truncate[data-ag-dir="rtl"] {
        text-align: start !important;
      }

      /* Lexical editor stability: never isolate individual text spans; isolate @mention & file pills */
      [contenteditable="true"] [data-lexical-text="true"] {
        unicode-bidi: normal !important;
      }

      [contenteditable="true"] [contenteditable="false"],
      [contenteditable="true"] [data-lexical-decorator="true"] {
        direction: ltr !important;
        text-align: left !important;
        unicode-bidi: isolate !important;
        display: inline-flex !important;
      }

      /* Protect icon fonts */
      .codicon, [class*="codicon-"] {
        font-family: codicon !important;
      }
      .google-symbols {
        font-family: "Google Symbols" !important;
      }
      .material-symbols-outlined {
        font-family: "Material Symbols Outlined" !important;
      }
      .material-symbols-rounded {
        font-family: "Material Symbols Rounded" !important;
      }
      .material-icons {
        font-family: "Material Icons" !important;
      }
    `;
  }

  // =========================================================================
  // Browser / Electron Runtime Controller
  // =========================================================================
  function mountBrowserRuntime() {
    if (typeof window === 'undefined' || typeof document === 'undefined') return;
    if (window.__agPersianRtlMounted) return;
    window.__agPersianRtlMounted = true;

    const INJECTED_FONT_BASE64 = '__FONT_BASE64__';
    const fontBase64 =
      typeof INJECTED_FONT_BASE64 === 'string' &&
      !INJECTED_FONT_BASE64.startsWith('__')
        ? INJECTED_FONT_BASE64
        : '';

    const INJECTED_CONFIG = /* __RTL_CONFIG_START__ */ null /* __RTL_CONFIG_END__ */;

    function loadInitialConfig() {
      if (INJECTED_CONFIG && typeof INJECTED_CONFIG === 'object') {
        return sanitizeConfig(INJECTED_CONFIG);
      }
      try {
        const stored = window.localStorage?.getItem('ag-persian-rtl-config');
        if (stored) return sanitizeConfig(JSON.parse(stored));
      } catch (_) {}
      return { ...DEFAULT_CONFIG };
    }

    const state = loadInitialConfig();
    const STYLE_ID = 'ag-persian-rtl-style';
    const PANEL_ID = 'ag-persian-rtl-panel';
    const TRIGGER_ID = 'ag-persian-rtl-trigger';
    const SETTINGS_BTN_ID = 'ag-persian-rtl-settings-btn';
    const MENU_ITEM_ID = 'ag-persian-rtl-menu-item';
    const STORAGE_KEY = 'ag-persian-rtl-config';

    const SKIP_ANCESTOR_SELECTOR = [
      'pre',
      'code',
      'kbd',
      'samp',
      'var',
      '.monaco-editor',
      '.monaco-diff-editor',
      '.part.terminal',
      '.terminal',
      '.terminal-wrapper',
      '.xterm',
      '.katex',
      '.katex-display',
      '.mermaid',
      'svg',
      'canvas',
      '.part.titlebar',
      '.part.activitybar',
      '.part.statusbar',
      '.menubar',
      '.tabs-container',
      '.breadcrumbs-control',
      '.explorer-viewlet',
      `#${PANEL_ID}`,
      `#${TRIGGER_ID}`,
      `#${SETTINGS_BTN_ID}`,
      `#${MENU_ITEM_ID}`,
    ].join(', ');

    const CHAT_CONTAINER_SELECTOR = [
      '.prose',
      '.markdown-body',
      '.rendered-markdown',
      '.leading-relaxed',
      '.md-divider-spacing',
      '[data-testid="conversation-view"]',
      '[data-testid="chat-message"]',
      '[data-testid="user-input-step"]',
      '[data-testid="user-message-bubble"]',
      '.user-message-text',
      '[role="radiogroup"]',
      'label[for^="ask-opt-"]',
      '[contenteditable="true"]',
      'textarea[data-testid="ask-question-writein"]',
    ].join(', ');

    const PROSE_BLOCKS_SELECTOR = [
      '.prose',
      '.prose p',
      '.prose li',
      '.prose h1',
      '.prose h2',
      '.prose h3',
      '.prose h4',
      '.prose h5',
      '.prose h6',
      '.prose blockquote',
      '.prose ul',
      '.prose ol',
      '.prose table',
      '.prose th',
      '.prose td',
      '.markdown-body p',
      '.markdown-body li',
      '.markdown-body h1',
      '.markdown-body h2',
      '.markdown-body h3',
      '.markdown-body h4',
      '.markdown-body blockquote',
      '.markdown-body ul',
      '.markdown-body ol',
      '.markdown-body table',
      '.rendered-markdown p',
      '.rendered-markdown li',
      '.rendered-markdown h1',
      '.rendered-markdown h2',
      '.rendered-markdown h3',
      '.rendered-markdown blockquote',
      '.leading-relaxed',
      '.leading-relaxed > *:not(.md-table-host)',
      '[data-testid="chat-message"] > *:not(.md-table-host)',
      '[data-testid="user-input-step"]',
      '[data-testid="user-input-step"] > *:not(.md-table-host)',
      '[data-testid="user-input-step"] .whitespace-pre-wrap',
      '[data-testid="user-message-bubble"]',
      '[data-testid="user-message-bubble"] > *',
      '[data-testid="user-message-bubble"] .whitespace-pre-wrap',
      '.user-message-text',
      '.whitespace-pre-wrap',
      '[role="navigation"][aria-label="Sidebar"] .truncate',
      '.truncate',
      '[data-testid="conversation-view"] p',
      '[data-testid="conversation-view"] li',
      '[data-testid="conversation-view"] h1',
      '[data-testid="conversation-view"] h2',
      '[data-testid="conversation-view"] h3',
      '[data-testid="conversation-view"] h4',
      '[data-testid="conversation-view"] blockquote',
      'div:has(> [role="radiogroup"])',
      'label[for^="ask-opt-"]',
      '[contenteditable="true"]',
      '[contenteditable="true"] p',
      'textarea[data-testid="ask-question-writein"]',
      'p',
      'li',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'blockquote',
      'td',
      'th',
      'dd',
      'dt',
      'summary',
      'figcaption',
      'label',
      'textarea',
    ].join(', ');

    const writtenTextNodes = new WeakMap(); // Text -> last value written by us
    const originalTextNodes = new WeakMap(); // Text -> clean original before isolate
    const origFontMap = new WeakMap(); // Element -> original computed font-family
    const trackedDocuments = new WeakSet();

    const FONT_SKIP_SELECTOR = [
      'pre',
      'code',
      'kbd',
      'samp',
      'var',
      'script',
      'style',
      'noscript',
      'svg',
      'canvas',
      '.monaco-editor',
      '.monaco-diff-editor',
      '.part.terminal',
      '.terminal',
      '.terminal-wrapper',
      '.xterm',
      '.katex',
      '.katex-display',
      '.mermaid',
      '.codicon',
      '[class*="codicon-"]',
      '.google-symbols',
      '.material-symbols-outlined',
      '.material-symbols-rounded',
      '.material-icons',
      `#${PANEL_ID}`,
    ].join(', ');

    function getAccessibleDocuments() {
      const docs = [document];
      const collectFrames = (doc) => {
        const frames = doc.querySelectorAll('iframe');
        for (const frame of frames) {
          try {
            const subDoc = frame.contentDocument;
            if (subDoc && subDoc.body && !docs.includes(subDoc)) {
              docs.push(subDoc);
              collectFrames(subDoc);
            }
          } catch (_) {}
        }
      };
      try {
        collectFrames(document);
      } catch (_) {}
      return docs;
    }

    function extractProseText(el) {
      if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
        return el.value || '';
      }
      let buf = '';
      const walker = el.ownerDocument.createTreeWalker(
        el,
        NodeFilter.SHOW_TEXT,
        {
          acceptNode(node) {
            const p = node.parentElement;
            if (!p) return NodeFilter.FILTER_REJECT;
            if (p.closest('code, pre, kbd, samp, var, style, script, noscript, template, .katex, .mermaid, svg')) {
              return NodeFilter.FILTER_REJECT;
            }
            return NodeFilter.FILTER_ACCEPT;
          },
        }
      );
      let n;
      while ((n = walker.nextNode())) {
        buf += n.nodeValue || '';
      }
      return buf;
    }

    function applyStyleToDoc(doc) {
      if (!doc || !doc.head) return;
      let styleEl = doc.getElementById(STYLE_ID);
      if (!state.enabled) {
        if (styleEl) styleEl.textContent = '';
        return;
      }
      if (!styleEl) {
        styleEl = doc.createElement('style');
        styleEl.id = STYLE_ID;
        doc.head.appendChild(styleEl);
      }
      const nextCss = buildCss(state, fontBase64);
      if (styleEl.textContent !== nextCss) {
        styleEl.textContent = nextCss;
      }
    }

    function setAttr(el, name, value) {
      if (value === null || value === undefined) {
        if (el.hasAttribute(name)) el.removeAttribute(name);
      } else if (el.getAttribute(name) !== value) {
        el.setAttribute(name, value);
      }
    }

    function restoreAllInDoc(doc) {
      doc.querySelectorAll('[data-ag-dir]').forEach((el) => {
        el.removeAttribute('data-ag-dir');
      });
      doc.querySelectorAll('[data-ag-bidi]').forEach((el) => {
        el.removeAttribute('data-ag-bidi');
      });
      doc.querySelectorAll('[data-ag-fa]').forEach((el) => {
        el.removeAttribute('data-ag-fa');
        el.style?.removeProperty('--ag-orig-font');
      });
      doc.querySelectorAll('[data-ag-bubble-rtl]').forEach((el) => {
        el.removeAttribute('data-ag-bubble-rtl');
      });
      doc.querySelectorAll('[data-ag-user-wrap]').forEach((el) => {
        el.removeAttribute('data-ag-user-wrap');
      });
      doc.querySelectorAll('[data-ag-user-actions]').forEach((el) => {
        el.removeAttribute('data-ag-user-actions');
      });
      doc.querySelectorAll('[data-ag-table-wrap]').forEach((el) => {
        el.removeAttribute('data-ag-table-wrap');
      });
      if (!doc.body) return;
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      let node;
      while ((node = walker.nextNode())) {
        if (writtenTextNodes.has(node)) {
          const orig = originalTextNodes.get(node);
          const clean =
            typeof orig === 'string'
              ? orig
              : stripBidiIsolates(node.nodeValue || '');
          if (node.nodeValue !== clean) node.nodeValue = clean;
          writtenTextNodes.delete(node);
          originalTextNodes.delete(node);
        }
      }
    }

    function updatePersianFontsInDoc(doc) {
      if (!doc || !doc.body || !state.enabled) return;

      const faElements = new Set();
      const walker = doc.createTreeWalker(
        doc.body,
        NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT,
        {
          acceptNode(node) {
            if (node.nodeType === 1) {
              return node.matches(FONT_SKIP_SELECTOR)
                ? NodeFilter.FILTER_REJECT
                : NodeFilter.FILTER_SKIP;
            }
            if (node.nodeValue && PERSIAN_LETTER_RE.test(node.nodeValue)) {
              return NodeFilter.FILTER_ACCEPT;
            }
            return NodeFilter.FILTER_SKIP;
          },
        }
      );

      let textNode;
      while ((textNode = walker.nextNode())) {
        const parent = textNode.parentElement;
        if (parent && !parent.closest(FONT_SKIP_SELECTOR)) {
          faElements.add(parent);
          if (parent.tagName === 'OPTION' && parent.parentElement?.tagName === 'SELECT') {
            faElements.add(parent.parentElement);
          }
        }
      }

      doc.querySelectorAll('input, textarea').forEach((el) => {
        if (el.closest(FONT_SKIP_SELECTOR)) return;
        if (hasPersian(el.value || '') || hasPersian(el.placeholder || '')) {
          faElements.add(el);
        }
      });

      doc.querySelectorAll('[data-ag-fa="1"]').forEach((el) => {
        if (!faElements.has(el)) {
          el.removeAttribute('data-ag-fa');
          el.style?.removeProperty('--ag-orig-font');
        }
      });

      const view = doc.defaultView || window;
      for (const el of faElements) {
        if (!origFontMap.has(el) && !el.hasAttribute('data-ag-fa')) {
          try {
            const computedFont = view.getComputedStyle(el)?.fontFamily || '';
            if (computedFont && !/AgPersianFont/i.test(computedFont)) {
              origFontMap.set(el, computedFont);
              el.style.setProperty('--ag-orig-font', computedFont);
            }
          } catch (_) {}
        }
        setAttr(el, 'data-ag-fa', '1');
      }
    }

    function updateDirectionsInDoc(doc) {
      if (!doc || !doc.body) return;
      if (!state.enabled) {
        restoreAllInDoc(doc);
        return;
      }

      const candidates = doc.querySelectorAll(PROSE_BLOCKS_SELECTOR);
      for (const el of candidates) {
        if (el.closest(SKIP_ANCESTOR_SELECTOR) || el.closest('.md-table-host')) {
          setAttr(el, 'data-ag-dir', null);
          continue;
        }
        const inChat = Boolean(el.closest(CHAT_CONTAINER_SELECTOR));
        const isThinking = Boolean(
          el.closest('.cursor-edit.text-secondary-foreground')
        );
        const parentRtl = el.parentElement
          ? el.parentElement.closest('[data-ag-dir="rtl"]')
          : null;
        const inPersianContext = Boolean(parentRtl);

        const proseText = extractProseText(el);
        const alertBox = el.closest('blockquote, .markdown-alert, [class*="markdown-alert"]');
        const isAlertTitle =
          Boolean(alertBox) &&
          (el.matches('.markdown-alert-title, [class*="alert-title"]') ||
            ALERT_TITLE_RE.test(proseText.trim())) &&
          hasPersian(extractProseText(alertBox));
        const dir = detectBlockDir(proseText, {
          mode: state.mode,
          inChatContainer: inChat,
          inPersianContext: inPersianContext || isAlertTitle,
          isThinking,
          isAlertTitle,
        });
        setAttr(el, 'data-ag-dir', dir);
      }

      // Ensure alert title bars inside Persian blockquotes/alerts align to the right
      doc.querySelectorAll('.markdown-alert, [class*="markdown-alert"]').forEach((alertEl) => {
        if (alertEl.closest(SKIP_ANCESTOR_SELECTOR)) return;
        if (hasPersian(extractProseText(alertEl))) {
          setAttr(alertEl, 'data-ag-dir', 'rtl');
          alertEl.querySelectorAll('.markdown-alert-title, [class*="alert-title"]').forEach((t) => {
            setAttr(t, 'data-ag-dir', 'rtl');
          });
        }
      });

      // Preserve .md-table-host LTR geometry while setting direction directly on <table>
      doc.querySelectorAll('.md-table-host table, .md-table-frame table, table').forEach((table) => {
        if (table.closest('.monaco-editor, .monaco-diff-editor, .xterm, .part.terminal, #ag-persian-rtl-panel')) {
          return;
        }
        const dir = detectBlockDir(extractProseText(table), {
          mode: state.mode,
          inChatContainer: true,
        });
        setAttr(table, 'data-ag-dir', dir);
      });

      // Smart RTL for markdown/plaintext <pre> blocks and markdown code block previews
      doc.querySelectorAll('[data-markdown-root] pre, .prose pre, .markdown-body pre, [data-testid="chat-message"] pre, [data-testid="conversation-view"] pre').forEach((pre) => {
        if (pre.closest('.monaco-editor, .xterm, #ag-persian-rtl-panel')) return;
        const langEl = pre.querySelector('.font-sans, [class*="text-muted-foreground"], [data-language], code[class*="language-"]');
        let lang = '';
        if (langEl) {
          if (langEl.getAttribute('data-language')) {
            lang = langEl.getAttribute('data-language');
          } else if (typeof langEl.className === 'string' && langEl.className.includes('language-')) {
            const m = langEl.className.match(/language-([a-z0-9_-]+)/i);
            if (m) lang = m[1];
          } else {
            lang = (langEl.textContent || '').trim();
          }
        }
        lang = (lang || '').toLowerCase();
        const isTextOrMd = !lang || ['markdown', 'md', 'text', 'txt', 'plaintext'].includes(lang);
        const previewEl = pre.querySelector('[data-testid="markdown-code-block-preview"]');
        const contentEl = previewEl || pre.querySelector('.code-block, code') || pre;
        const txt = stripBidiIsolates(contentEl.textContent || '').replace(ZERO_WIDTH_RE, '').trim();
        if (isTextOrMd && hasPersian(txt)) {
          setAttr(pre, 'data-ag-dir', 'rtl');
          if (previewEl) setAttr(previewEl, 'data-ag-dir', 'rtl');
        } else {
          if (pre.getAttribute('data-ag-dir') === 'rtl') setAttr(pre, 'data-ag-dir', null);
          if (previewEl && previewEl.getAttribute('data-ag-dir') === 'rtl') setAttr(previewEl, 'data-ag-dir', null);
        }
      });

      // Isolate pure-LTR links (URLs, filenames) inside RTL containers
      doc.querySelectorAll('[data-ag-dir="rtl"] a').forEach((link) => {
        if (link.closest(SKIP_ANCESTOR_SELECTOR)) return;
        const txt = link.textContent || '';
        if (txt && !hasPersian(txt)) {
          setAttr(link, 'data-ag-bidi', 'iso-ltr');
        } else {
          setAttr(link, 'data-ag-bidi', null);
        }
      });
    }

    function alignUserBubblesInDoc(doc) {
      if (!doc || !doc.body || !state.enabled) return;
      const view = doc.defaultView || window;

      const bubbleEls = new Set();
      const wrapCols = new Set();
      const wrapRows = new Set();
      const wrapGrids = new Set();
      const wrapBlocks = new Set();
      const actionEls = new Set();

      const hasOtherTurnProseSibling = (parent, selfEl) => {
        for (const ch of parent.children) {
          if (ch === selfEl) continue;
          if (ch.matches('.prose, .markdown-body, pre') || ch.querySelector('.prose, .markdown-body, pre')) {
            return true;
          }
        }
        return false;
      };

      const isCompactActionRow = (el) => {
        if (!el || el.nodeType !== 1) return false;
        if (el.querySelector('.prose, .markdown-body, pre, [contenteditable="true"]')) return false;
        const r = el.getBoundingClientRect();
        if (r.height <= 0 || r.height > 48) return false;
        const hasActions = Boolean(el.querySelector('button, svg'));
        const txt = (el.textContent || '').trim();
        return hasActions || /\bago\b|\d+[smhd]\b/i.test(txt);
      };

      const markTurnAlignment = (bubbleBox) => {
        if (!bubbleBox || !bubbleBox.parentElement) return;
        // Walk up through any equal-width single-turn wrappers to find the outermost
        // narrowed wrapper whose parent is wider (handles w-fit / max-w-* multi-div stacks).
        let cur = bubbleBox;
        let topNarrow = bubbleBox;
        for (let step = 0; step < 6; step++) {
          const p = cur.parentElement;
          if (!p || p === doc.body) break;
          if (p.matches('[data-testid="conversation-view"], main, [role="log"], nav, aside')) break;
          if (p.children.length > 8 || hasOtherTurnProseSibling(p, cur)) break;
          const gp = p.parentElement;
          if (!gp) break;
          const pRect = p.getBoundingClientRect();
          const gpRect = gp.getBoundingClientRect();
          if (pRect.width > 0 && gpRect.width - pRect.width >= 24) {
            topNarrow = p;
          }
          cur = p;
        }
        const box = topNarrow;
        bubbleEls.add(box);

        // Also catch a full-width action row sibling right below the bubble inside the same wrapper
        if (isCompactActionRow(bubbleBox.nextElementSibling)) {
          actionEls.add(bubbleBox.nextElementSibling);
        }
        if (isCompactActionRow(box.nextElementSibling)) {
          actionEls.add(box.nextElementSibling);
        }

        const parent = box.parentElement;
        if (
          parent &&
          parent !== doc.body &&
          !parent.matches('[data-testid="conversation-view"], main, [role="log"]') &&
          parent.children.length <= 8 &&
          !hasOtherTurnProseSibling(parent, box)
        ) {
          const pStyle = view.getComputedStyle(parent);
          if (pStyle.display === 'flex' || pStyle.display === 'inline-flex') {
            if (pStyle.flexDirection.startsWith('column')) wrapCols.add(parent);
            else wrapRows.add(parent);
          } else if (pStyle.display === 'grid' || pStyle.display === 'inline-grid') {
            wrapGrids.add(parent);
          } else {
            wrapBlocks.add(parent);
          }
          if (isCompactActionRow(parent.nextElementSibling)) {
            actionEls.add(parent.nextElementSibling);
          }
        }
      };

      const findInnerRoundedBubble = (rootEl) => {
        const divs = rootEl.querySelectorAll('div');
        const rootWidth = rootEl.getBoundingClientRect().width;
        for (const d of divs) {
          if (d.closest(SKIP_ANCESTOR_SELECTOR)) continue;
          const st = view.getComputedStyle(d);
          const hasRadius = parseFloat(st.borderTopLeftRadius || '0') >= 6;
          const hasBg =
            st.backgroundColor &&
            st.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
            st.backgroundColor !== 'transparent';
          const hasBorder =
            parseFloat(st.borderTopWidth || '0') > 0 &&
            st.borderTopColor !== 'rgba(0, 0, 0, 0)';
          if (hasRadius && (hasBg || hasBorder)) {
            const r = d.getBoundingClientRect();
            if (r.width >= 36 && r.height >= 20 && (rootWidth - r.width >= 24 || d.parentElement)) {
              return d;
            }
          }
        }
        return null;
      };

      doc
        .querySelectorAll('[data-testid="user-input-step"], [data-testid="user-message-bubble"], .user-message-text')
        .forEach((step) => {
          if (step.closest(SKIP_ANCESTOR_SELECTOR)) return;
          const dir = detectBlockDir(extractProseText(step), {
            mode: state.mode,
            inChatContainer: true,
          });
          if (dir === 'rtl') {
            const innerBubble = findInnerRoundedBubble(step);
            markTurnAlignment(innerBubble || step);
          }
        });

      const chatRoots = new Set(
        doc.querySelectorAll('[data-testid="conversation-view"]')
      );
      doc
        .querySelectorAll(
          '.prose, .leading-relaxed, .whitespace-pre-wrap, [data-testid="chat-message"], [data-testid="user-input-step"], [data-testid="user-message-bubble"]'
        )
        .forEach((el) => {
          const scrollParent = el.closest('[style*="overflow"], [class*="overflow"], main');
          if (scrollParent && !scrollParent.closest('nav, aside, [role="dialog"], [role="menu"]')) {
            chatRoots.add(scrollParent);
          }
        });
      if (chatRoots.size === 0 && doc.body) {
        chatRoots.add(doc.body);
      }

      const seenCandidates = new Set();
      for (const root of chatRoots) {
        const candidates = root.querySelectorAll('[data-ag-dir="rtl"], [data-ag-fa="1"]');
        for (const el of candidates) {
          if (seenCandidates.has(el)) continue;
          seenCandidates.add(el);
          if (
            el.closest(
              `${SKIP_ANCESTOR_SELECTOR}, [contenteditable="true"], [role="dialog"], [role="menu"], nav, aside, button, a, table`
            )
          ) {
            continue;
          }
          let cur = el;
          for (let depth = 0; depth < 7 && cur && cur !== root && cur !== doc.body; depth++) {
            if (cur.matches('button, a, pre, code, [data-testid="conversation-view"], main')) {
              break;
            }
            if (cur.parentElement?.closest('.prose, .markdown-body')) {
              cur = cur.parentElement;
              continue;
            }
            const st = view.getComputedStyle(cur);
            const hasRadius = parseFloat(st.borderTopLeftRadius || '0') >= 6;
            const hasBg =
              st.backgroundColor &&
              st.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
              st.backgroundColor !== 'transparent';
            const hasBorder =
              parseFloat(st.borderTopWidth || '0') > 0 &&
              st.borderTopColor !== 'rgba(0, 0, 0, 0)';

            if (hasRadius && (hasBg || hasBorder) && cur.parentElement) {
              const r = cur.getBoundingClientRect();
              const pr = cur.parentElement.getBoundingClientRect();
              const gpr = cur.parentElement.parentElement?.getBoundingClientRect();
              const ggpr = cur.parentElement.parentElement?.parentElement?.getBoundingClientRect();
              const isShrunk =
                pr.width - r.width >= 24 ||
                (gpr && gpr.width - r.width >= 24) ||
                (ggpr && ggpr.width - r.width >= 24);

              if (r.width >= 36 && r.height >= 20 && r.height <= 600 && isShrunk) {
                const dir = detectBlockDir(extractProseText(cur), {
                  mode: state.mode,
                  inChatContainer: true,
                });
                if (dir === 'rtl') {
                  markTurnAlignment(cur);
                  break;
                }
              }
            }
            cur = cur.parentElement;
          }
        }
      }

      doc.querySelectorAll('[data-ag-bubble-rtl="1"]').forEach((el) => {
        if (!bubbleEls.has(el)) el.removeAttribute('data-ag-bubble-rtl');
      });
      doc.querySelectorAll('[data-ag-user-wrap]').forEach((el) => {
        if (
          !wrapCols.has(el) &&
          !wrapRows.has(el) &&
          !wrapGrids.has(el) &&
          !wrapBlocks.has(el)
        ) {
          el.removeAttribute('data-ag-user-wrap');
        }
      });
      doc.querySelectorAll('[data-ag-user-actions="1"]').forEach((el) => {
        if (!actionEls.has(el)) el.removeAttribute('data-ag-user-actions');
      });

      for (const el of bubbleEls) setAttr(el, 'data-ag-bubble-rtl', '1');
      for (const el of wrapCols) setAttr(el, 'data-ag-user-wrap', 'col');
      for (const el of wrapRows) setAttr(el, 'data-ag-user-wrap', 'row');
      for (const el of wrapGrids) setAttr(el, 'data-ag-user-wrap', 'grid');
      for (const el of wrapBlocks) setAttr(el, 'data-ag-user-wrap', 'block');
      for (const el of actionEls) setAttr(el, 'data-ag-user-actions', '1');
    }

    function fixRtlTablesInDoc(doc) {
      if (!doc || !doc.body || !state.enabled) return;
      const wraps = new Set();
      const PROSE_STOP_RE =
        '.prose, .markdown-body, .rendered-markdown, .leading-relaxed, [data-testid="conversation-view"], [data-testid="chat-message"], [data-testid="user-input-step"], main, [role="dialog"], nav, aside';

      doc.querySelectorAll('table').forEach((table) => {
        if (table.closest(SKIP_ANCESTOR_SELECTOR)) return;
        const isRtlTable =
          table.getAttribute('data-ag-dir') === 'rtl' ||
          Boolean(table.closest('[data-ag-dir="rtl"]')) ||
          hasPersian(table.textContent || '');
        if (!isRtlTable) return;

        let cur = table;
        for (let depth = 0; depth < 4; depth++) {
          const p = cur.parentElement;
          if (!p || p === doc.body || p.matches(PROSE_STOP_RE)) break;
          let hasProseSibling = false;
          for (const ch of p.children) {
            if (ch === cur) continue;
            if (ch.matches('p, h1, h2, h3, h4, h5, h6, ul, ol, blockquote, pre, table')) {
              hasProseSibling = true;
              break;
            }
          }
          if (hasProseSibling || p.children.length > 3) break;
          wraps.add(p);
          cur = p;
        }
      });

      doc.querySelectorAll('[data-ag-table-wrap="1"]').forEach((el) => {
        if (!wraps.has(el)) el.removeAttribute('data-ag-table-wrap');
      });
      for (const el of wraps) setAttr(el, 'data-ag-table-wrap', '1');
    }

    function isolateBidiInDoc(doc) {
      if (!doc || !doc.body || !state.enabled) return;
      if (!state.smartBidi) {
        const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          if (writtenTextNodes.has(node)) {
            const clean = stripBidiIsolates(node.nodeValue || '');
            if (node.nodeValue !== clean) node.nodeValue = clean;
            writtenTextNodes.delete(node);
            originalTextNodes.delete(node);
          }
        }
        return;
      }

      const rtlRoots = doc.querySelectorAll('[data-ag-dir="rtl"]');
      const seen = new Set();

      for (const rootEl of rtlRoots) {
        if (rootEl.closest('[contenteditable="true"]')) continue;
        const walker = doc.createTreeWalker(
          rootEl,
          NodeFilter.SHOW_TEXT,
          {
            acceptNode(node) {
              const p = node.parentElement;
              if (!p) return NodeFilter.FILTER_REJECT;
              if (
                p.closest(
                  `${SKIP_ANCESTOR_SELECTOR}, [contenteditable="true"], [data-ag-dir="ltr"], [data-ag-bidi="iso-ltr"], textarea, input, select, option`
                )
              ) {
                return NodeFilter.FILTER_REJECT;
              }
              return NodeFilter.FILTER_ACCEPT;
            },
          }
        );

        let tNode;
        while ((tNode = walker.nextNode())) {
          if (seen.has(tNode)) continue;
          seen.add(tNode);

          const cur = tNode.nodeValue || '';
          if (!cur || !ISOLATE_TRIGGER_RE.test(cur)) continue;
          if (writtenTextNodes.get(tNode) === cur) continue;

          const clean = stripBidiIsolates(cur);
          const next = isolateMixedBidi(clean);
          if (next !== cur) {
            originalTextNodes.set(tNode, clean);
            writtenTextNodes.set(tNode, next);
            tNode.nodeValue = next;
          }
        }
      }
    }

    let dirRaf = 0;
    let bidiTimer = null;
    let uiTimer = null;

    function scheduleDirections() {
      if (dirRaf) return;
      dirRaf = window.requestAnimationFrame(() => {
        dirRaf = 0;
        for (const doc of getAccessibleDocuments()) {
          applyStyleToDoc(doc);
          updateDirectionsInDoc(doc);
          updatePersianFontsInDoc(doc);
          fixRtlTablesInDoc(doc);
          alignUserBubblesInDoc(doc);
        }
      });
    }

    function scheduleBidi() {
      if (bidiTimer) clearTimeout(bidiTimer);
      bidiTimer = setTimeout(() => {
        bidiTimer = null;
        for (const doc of getAccessibleDocuments()) {
          isolateBidiInDoc(doc);
        }
      }, 160);
    }

    function scheduleUiSync(delayMs = 100) {
      if (uiTimer) clearTimeout(uiTimer);
      uiTimer = setTimeout(() => {
        uiTimer = null;
        refreshTriggerUI();
      }, delayMs);
    }

    function runFullSync() {
      for (const doc of getAccessibleDocuments()) {
        attachDocObservers(doc);
        applyStyleToDoc(doc);
        updateDirectionsInDoc(doc);
        updatePersianFontsInDoc(doc);
        fixRtlTablesInDoc(doc);
        alignUserBubblesInDoc(doc);
        isolateBidiInDoc(doc);
      }
      refreshTriggerUI();
      refreshPanelUI();
    }

    function saveConfig() {
      try {
        window.localStorage?.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (_) {}
      try {
        console.log('AG_PERSIAN_RTL_SAVE|' + JSON.stringify(state));
      } catch (_) {}
    }

    function isOurMutation(mutation) {
      if (mutation.type === 'attributes') {
        const attr = mutation.attributeName;
        return (
          attr === 'data-ag-dir' ||
          attr === 'data-ag-bidi' ||
          attr === 'data-ag-fa' ||
          attr === 'data-ag-bubble-rtl' ||
          attr === 'data-ag-user-wrap' ||
          attr === 'data-ag-user-actions' ||
          attr === 'data-ag-table-wrap'
        );
      }
      if (mutation.type === 'characterData') {
        return writtenTextNodes.get(mutation.target) === mutation.target.nodeValue;
      }
      if (mutation.type === 'childList') {
        const nodes = [...mutation.addedNodes, ...mutation.removedNodes];
        if (
          nodes.length > 0 &&
          nodes.every(
            (n) =>
              n.nodeType === 1 &&
              typeof n.id === 'string' &&
              n.id.startsWith('ag-persian-rtl')
          )
        ) {
          return true;
        }
      }
      return false;
    }

    function attachDocObservers(doc) {
      if (!doc || !doc.body || trackedDocuments.has(doc)) return;
      trackedDocuments.add(doc);

      doc.body.addEventListener('input', scheduleDirections, { capture: true });
      doc.body.addEventListener('focusin', scheduleDirections, { capture: true });

      // Clean copy-paste: strip invisible LRI/PDI isolates from clipboard plain text
      doc.addEventListener(
        'copy',
        (e) => {
          const target = e.target;
          if (
            target &&
            typeof target.closest === 'function' &&
            target.closest(
              '.monaco-editor, .xterm, .part.terminal, [contenteditable="true"], input, textarea'
            )
          ) {
            return;
          }
          const sel = doc.getSelection ? doc.getSelection() : null;
          const txt = sel ? sel.toString() : '';
          if (txt && STRIP_BIDI_RE.test(txt) && e.clipboardData) {
            e.clipboardData.setData('text/plain', stripBidiIsolates(txt));
            e.preventDefault();
          }
        },
        { capture: true }
      );

      doc.addEventListener(
        'keydown',
        (e) => {
          if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyR') {
            e.preventDefault();
            state.enabled = !state.enabled;
            saveConfig();
            runFullSync();
          } else if (e.altKey && !e.ctrlKey && !e.metaKey && e.code === 'KeyP') {
            e.preventDefault();
            togglePanel();
          } else if (e.key === 'Escape') {
            const panel = document.getElementById(PANEL_ID);
            if (panel && panel.style.display === 'block') {
              panel.style.display = 'none';
              e.preventDefault();
              e.stopPropagation();
            }
          }
        },
        { capture: true }
      );

      if (doc === document) {
        doc.addEventListener(
          'click',
          () => {
            scheduleUiSync(60);
            setTimeout(() => refreshTriggerUI(), 260);
          },
          { capture: true }
        );
      }

      const observer = new MutationObserver((mutations) => {
        if (mutations.every(isOurMutation)) return;
        scheduleDirections();
        scheduleBidi();
        if (doc === document && mutations.some((m) => m.type === 'childList')) {
          scheduleUiSync(120);
        }
      });

      observer.observe(doc.body, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    }

    // =======================================================================
    // Trusted-Types-Safe Pure DOM Persian Settings UI
    // =======================================================================
    function h(tag, css, children, props) {
      const node = document.createElement(tag);
      if (css) node.style.cssText = css;
      if (props) Object.assign(node, props);
      if (children !== undefined && children !== null) {
        const list = Array.isArray(children) ? children : [children];
        for (const item of list) {
          if (item === null || item === undefined) continue;
          node.appendChild(
            typeof item === 'string' ? document.createTextNode(item) : item
          );
        }
      }
      return node;
    }

    let uiRefs = null;

    function buildPanel() {
      let existing = document.getElementById(PANEL_ID);
      if (existing) return existing;

      const panel = h(
        'div',
        [
          'display:none',
          'position:fixed',
          'z-index:2147483600',
          'bottom:34px',
          'left:14px',
          'width:310px',
          'background:var(--vscode-editorWidget-background, #181c24)',
          'color:var(--vscode-editorWidget-foreground, #f1f5f9)',
          'border:1px solid var(--vscode-widget-border, rgba(148,163,184,0.28))',
          'border-radius:12px',
          'box-shadow:0 18px 44px rgba(0,0,0,0.55)',
          'padding:14px',
          'direction:rtl',
          'text-align:right',
          'font-family:"AgPersianFont", "Vazirmatn", "Segoe UI", Tahoma, sans-serif',
          'font-size:12px',
          'line-height:1.6',
          'box-sizing:border-box',
          'user-select:none',
        ].join(';'),
        null,
        { id: PANEL_ID }
      );

      for (const evtName of ['pointerdown', 'mousedown', 'click']) {
        panel.addEventListener(evtName, (e) => {
          e.stopPropagation();
        });
      }

      const closeBtn = h(
        'button',
        'background:none;border:none;color:inherit;cursor:pointer;font-size:15px;opacity:0.7;padding:2px 6px;',
        '✕',
        { type: 'button', title: 'بستن (Esc)' }
      );
      closeBtn.addEventListener('click', () => {
        panel.style.display = 'none';
      });

      const header = h(
        'div',
        'display:flex;align-items:center;justify-content:space-between;padding-bottom:8px;margin-bottom:10px;border-bottom:1px solid rgba(148,163,184,0.2);',
        [
          h('div', null, [
            h('div', 'font-weight:700;font-size:13px;', 'راست‌چین فارسی Antigravity'),
            h(
              'div',
              'font-size:10px;opacity:0.7;',
              'میانبر: Alt+R (تغییر) • Alt+P (پنل)'
            ),
          ]),
          closeBtn,
        ]
      );

      // Master toggle
      const statusText = h('span', 'font-weight:600;', '');
      const masterBtn = h(
        'button',
        'cursor:pointer;padding:4px 12px;border-radius:999px;border:none;color:#fff;font-size:11px;font-family:inherit;',
        '',
        { type: 'button' }
      );
      masterBtn.addEventListener('click', () => {
        state.enabled = !state.enabled;
        saveConfig();
        runFullSync();
      });

      const masterRow = h(
        'div',
        'display:flex;align-items:center;justify-content:space-between;margin-bottom:10px;',
        [statusText, masterBtn]
      );

      // Body container
      const bodyWrap = h('div', 'display:flex;flex-direction:column;gap:10px;');

      // Mode segmented toggle
      const btnFull = h(
        'button',
        'flex:1;padding:5px 6px;border-radius:6px;border:1px solid rgba(148,163,184,0.3);cursor:pointer;font-size:11px;font-family:inherit;',
        'راست‌چین کامل',
        { type: 'button', title: 'کل گفت‌وگو راست‌چین، کد و ترمینال چپ‌چین' }
      );
      const btnSmart = h(
        'button',
        'flex:1;padding:5px 6px;border-radius:6px;border:1px solid rgba(148,163,184,0.3);cursor:pointer;font-size:11px;font-family:inherit;',
        'هوشمند دوزبانه',
        { type: 'button', title: 'پاراگراف‌های فارسی راست‌چین، انگلیسی محض چپ‌چین' }
      );
      btnFull.addEventListener('click', () => {
        state.mode = 'full';
        saveConfig();
        runFullSync();
      });
      btnSmart.addEventListener('click', () => {
        state.mode = 'smart';
        saveConfig();
        runFullSync();
      });

      const modeSection = h('div', null, [
        h('div', 'font-size:11px;opacity:0.85;margin-bottom:4px;', 'حالت جهت‌دهی:'),
        h('div', 'display:flex;gap:6px;', [btnFull, btnSmart]),
      ]);

      // Smart Bidi checkbox
      const bidiCheck = h('input', 'cursor:pointer;accent-color:#38bdf8;', null, {
        type: 'checkbox',
        checked: state.smartBidi,
      });
      bidiCheck.addEventListener('change', () => {
        state.smartBidi = bidiCheck.checked;
        saveConfig();
        runFullSync();
      });
      const bidiRow = h(
        'label',
        'display:flex;align-items:center;justify-content:space-between;cursor:pointer;gap:8px;',
        [
          h('span', 'font-size:11px;', 'ایزوله‌سازی کلمات انگلیسی و اعداد (Bidi)'),
          bidiCheck,
        ]
      );

      // Font input
      const inputCss =
        'width:135px;padding:4px 8px;border-radius:6px;border:1px solid rgba(148,163,184,0.35);background:var(--vscode-input-background,#0f172a);color:inherit;font-size:11px;direction:ltr;text-align:left;outline:none;';
      const faInput = h('input', inputCss, null, {
        type: 'text',
        placeholder: 'Vazirmatn',
        value: state.faFont,
      });
      faInput.addEventListener('input', () => {
        const val = faInput.value.trim();
        state.faFont = SAFE_FONT_RE.test(val) ? val : '';
        saveConfig();
        for (const doc of getAccessibleDocuments()) applyStyleToDoc(doc);
      });
      const fontRow = h(
        'div',
        'display:flex;align-items:center;justify-content:space-between;gap:8px;',
        [h('span', 'font-size:11px;', 'فونت فارسی:'), faInput]
      );

      // Line height slider
      const lhVal = h('span', 'font-size:11px;min-width:26px;text-align:center;direction:ltr;', state.lineHeight);
      const lhRange = h('input', 'width:95px;cursor:pointer;', null, {
        type: 'range',
        min: '1.4',
        max: '2.2',
        step: '0.1',
        value: state.lineHeight,
      });
      const lhReset = h(
        'button',
        'background:none;border:none;color:inherit;opacity:0.7;cursor:pointer;font-size:11px;padding:0 2px;',
        '↺',
        { type: 'button', title: 'بازنشانی به 1.7' }
      );
      lhRange.addEventListener('input', () => {
        state.lineHeight = lhRange.value;
        lhVal.textContent = state.lineHeight;
        saveConfig();
        for (const doc of getAccessibleDocuments()) applyStyleToDoc(doc);
      });
      lhReset.addEventListener('click', () => {
        state.lineHeight = '1.7';
        lhRange.value = '1.7';
        lhVal.textContent = '1.7';
        saveConfig();
        for (const doc of getAccessibleDocuments()) applyStyleToDoc(doc);
      });
      const lhRow = h(
        'div',
        'display:flex;align-items:center;justify-content:space-between;',
        [
          h('span', 'font-size:11px;', 'فاصله خطوط:'),
          h('div', 'display:flex;align-items:center;gap:4px;', [lhReset, lhRange, lhVal]),
        ]
      );

      // Font size slider
      const fsVal = h(
        'span',
        'font-size:11px;min-width:34px;text-align:center;',
        state.fontSize ? `${state.fontSize}px` : 'خودکار'
      );
      const fsRange = h('input', 'width:85px;cursor:pointer;', null, {
        type: 'range',
        min: '12',
        max: '20',
        step: '1',
        value: state.fontSize || '15',
      });
      const fsAuto = h(
        'button',
        'background:rgba(148,163,184,0.18);border:none;color:inherit;cursor:pointer;font-size:10px;padding:2px 6px;border-radius:4px;font-family:inherit;',
        'خودکار',
        { type: 'button' }
      );
      fsRange.addEventListener('input', () => {
        state.fontSize = fsRange.value;
        fsVal.textContent = `${state.fontSize}px`;
        saveConfig();
        for (const doc of getAccessibleDocuments()) applyStyleToDoc(doc);
      });
      fsAuto.addEventListener('click', () => {
        state.fontSize = '';
        fsVal.textContent = 'خودکار';
        saveConfig();
        for (const doc of getAccessibleDocuments()) applyStyleToDoc(doc);
      });
      const fsRow = h(
        'div',
        'display:flex;align-items:center;justify-content:space-between;',
        [
          h('span', 'font-size:11px;', 'اندازه متن:'),
          h('div', 'display:flex;align-items:center;gap:4px;', [fsAuto, fsRange, fsVal]),
        ]
      );

      const footer = h(
        'div',
        'margin-top:10px;padding-top:8px;border-top:1px solid rgba(148,163,184,0.2);display:flex;align-items:center;justify-content:space-between;font-size:10px;opacity:0.85;',
        [
          h(
            'a',
            'color:#38bdf8;text-decoration:none;direction:ltr;',
            'GitHub: ArminXYus',
            {
              href: 'https://github.com/ArminXYus/antigravity-persian-rtl',
              target: '_blank',
              rel: 'noopener noreferrer',
            }
          ),
          h(
            'a',
            'color:inherit;text-decoration:none;opacity:0.8;',
            'Releases',
            {
              href: 'https://github.com/ArminXYus/antigravity-persian-rtl/releases',
              target: '_blank',
              rel: 'noopener noreferrer',
            }
          ),
        ]
      );

      bodyWrap.append(modeSection, bidiRow, fontRow, lhRow, fsRow);
      panel.append(header, masterRow, bodyWrap, footer);
      document.body.appendChild(panel);

      uiRefs = { statusText, masterBtn, bodyWrap, btnFull, btnSmart, bidiCheck };
      refreshPanelUI();
      return panel;
    }

    function refreshPanelUI() {
      if (!uiRefs) return;
      uiRefs.statusText.textContent = state.enabled ? 'وضعیت: فعال' : 'وضعیت: غیرفعال';
      uiRefs.masterBtn.textContent = state.enabled ? 'خاموش کردن' : 'روشن کردن';
      uiRefs.masterBtn.style.background = state.enabled ? '#0284c7' : '#475569';
      uiRefs.bodyWrap.style.opacity = state.enabled ? '1' : '0.45';
      uiRefs.bodyWrap.style.pointerEvents = state.enabled ? 'auto' : 'none';

      const activeBtn = 'background:#0284c7;color:#fff;border-color:#0284c7;';
      const idleBtn = 'background:transparent;color:inherit;border-color:rgba(148,163,184,0.3);';
      uiRefs.btnFull.style.cssText =
        'flex:1;padding:5px 6px;border-radius:6px;border:1px solid;cursor:pointer;font-size:11px;font-family:inherit;' +
        (state.mode === 'full' ? activeBtn : idleBtn);
      uiRefs.btnSmart.style.cssText =
        'flex:1;padding:5px 6px;border-radius:6px;border:1px solid;cursor:pointer;font-size:11px;font-family:inherit;' +
        (state.mode === 'smart' ? activeBtn : idleBtn);
      uiRefs.bidiCheck.checked = state.smartBidi;
    }

    function isVisibleEl(el) {
      if (!el || !el.isConnected) return false;
      const style = window.getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') {
        return false;
      }
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && rect.height > 0;
    }

    const SETTINGS_CATEGORY_RE =
      /^(General|Appearance|Account|Models|Editor|Browser|MCP|Terminal|Shortcuts|Keyboard Shortcuts|Notifications|Privacy|Agent|Rules|Workflows|Audio|Voice|Extensions|Workspace|Preferences|Settings)$/i;

    function isExcludedFromSettingsDetection(el) {
      return Boolean(
        el.closest(
          `#${PANEL_ID}, [data-testid="conversation-view"], [data-testid="chat-message"], .prose, .monaco-editor, .xterm`
        )
      );
    }

    function looksLikeSettingsContainer(el) {
      if (!isVisibleEl(el) || isExcludedFromSettingsDetection(el)) return false;
      const rect = el.getBoundingClientRect();
      if (rect.width < 280 || rect.height < 180) return false;
      if (el.matches('[data-testid*="settings" i], [aria-label*="settings" i]')) return true;

      let categoryHits = 0;
      const nodes = el.querySelectorAll(
        'h1, h2, h3, [role="heading"], [role="tab"], nav button, aside button, button'
      );
      for (const n of nodes) {
        const txt = (n.textContent || '').trim();
        if (!txt || txt.length > 40) continue;
        if (/^(Settings|Preferences)$/i.test(txt) && n.matches('h1, h2, h3, [role="heading"]')) {
          return true;
        }
        if (SETTINGS_CATEGORY_RE.test(txt)) {
          categoryHits++;
          if (categoryHits >= 2) return true;
        }
      }
      return false;
    }

    function findSettingsContainer() {
      const dialogs = [...document.querySelectorAll('[role="dialog"], [aria-modal="true"]')];
      for (let i = dialogs.length - 1; i >= 0; i--) {
        if (looksLikeSettingsContainer(dialogs[i])) return dialogs[i];
      }

      const headings = document.querySelectorAll('h1, h2, [role="heading"]');
      for (const hd of headings) {
        if (!isVisibleEl(hd) || isExcludedFromSettingsDetection(hd)) continue;
        const txt = (hd.textContent || '').trim();
        if (!/^(Settings|Preferences)$/i.test(txt)) continue;
        const container =
          hd.closest('[data-testid*="settings" i], main, section, [class*="settings" i]') ||
          hd.parentElement?.parentElement;
        if (container && isVisibleEl(container)) {
          const r = container.getBoundingClientRect();
          if (r.width >= 300 && r.height >= 200) return container;
        }
      }
      return null;
    }

    function findSettingsMountArea(settingsEl) {
      const navCandidates = settingsEl.querySelectorAll('[role="tablist"], nav, aside');
      for (const nav of navCandidates) {
        if (!isVisibleEl(nav)) continue;
        const r = nav.getBoundingClientRect();
        const btns = nav.querySelectorAll('button, [role="tab"], a');
        if (r.width >= 90 && r.width <= 320 && r.height >= 120 && btns.length >= 2) {
          return { mode: 'sidebar', container: nav };
        }
      }

      const divCandidates = settingsEl.querySelectorAll('div');
      for (const div of divCandidates) {
        if (!isVisibleEl(div)) continue;
        const r = div.getBoundingClientRect();
        if (r.width < 100 || r.width > 300 || r.height < 140) continue;
        const directBtns = [...div.children].filter(
          (c) => c.matches('button, [role="tab"]') && isVisibleEl(c)
        );
        if (directBtns.length >= 3) {
          return { mode: 'sidebar', container: div };
        }
      }

      let bestScroll = null;
      let bestArea = 0;
      for (const el of settingsEl.querySelectorAll('div, section, main')) {
        if (!isVisibleEl(el)) continue;
        const st = window.getComputedStyle(el);
        if (st.overflowY === 'auto' || st.overflowY === 'scroll') {
          const area = el.clientWidth * el.clientHeight;
          if (el.clientWidth >= 240 && el.clientHeight >= 150 && area > bestArea) {
            bestArea = area;
            bestScroll = el;
          }
        }
      }
      return { mode: 'content', container: bestScroll || settingsEl };
    }

    function findSettingsMenu() {
      const menus = [...document.querySelectorAll('[role="menu"]')];
      for (let i = menus.length - 1; i >= 0; i--) {
        const menu = menus[i];
        if (!isVisibleEl(menu) || isExcludedFromSettingsDetection(menu)) continue;
        const items = menu.querySelectorAll('[role="menuitem"], button, a');
        for (const item of items) {
          if (/settings|preferences|keyboard shortcuts/i.test((item.textContent || '').trim())) {
            return menu;
          }
        }
      }
      return null;
    }

    function positionPanel(panel) {
      const hasStatusBar = Boolean(document.querySelector('.part.statusbar'));
      if (hasStatusBar) {
        if (panel.parentElement !== document.body && document.body) {
          document.body.appendChild(panel);
        }
        panel.style.top = 'auto';
        panel.style.bottom = '34px';
        panel.style.left = '14px';
        panel.style.transform = 'none';
        return;
      }

      const openDialog = findSettingsContainer();
      const targetHost =
        openDialog && openDialog.matches('[role="dialog"], [aria-modal="true"]')
          ? openDialog
          : document.body;
      if (targetHost && panel.parentElement !== targetHost) {
        targetHost.appendChild(panel);
      }
      panel.style.top = '50%';
      panel.style.left = '50%';
      panel.style.bottom = 'auto';
      panel.style.transform = 'translate(-50%, -50%)';
    }

    function togglePanel() {
      const panel = buildPanel();
      if (panel.style.display === 'block') {
        panel.style.display = 'none';
      } else {
        positionPanel(panel);
        refreshPanelUI();
        panel.style.display = 'block';
      }
    }

    function syncSettingsIntegration() {
      const settingsEl = findSettingsContainer();
      let settingsBtn = document.getElementById(SETTINGS_BTN_ID);

      if (settingsEl) {
        const { mode, container } = findSettingsMountArea(settingsEl);
        if (!settingsBtn || !settingsEl.contains(settingsBtn)) {
          if (settingsBtn) settingsBtn.remove();
          if (mode === 'sidebar') {
            const statusDot = h(
              'span',
              'font-size:10px;padding:1px 6px;border-radius:999px;font-weight:600;',
              ''
            );
            settingsBtn = h(
              'button',
              [
                'display:flex',
                'align-items:center',
                'justify-content:space-between',
                'gap:8px',
                'width:100%',
                'margin-top:8px',
                'padding:7px 10px',
                'border-radius:8px',
                'border:1px solid rgba(56,189,248,0.35)',
                'background:rgba(56,189,248,0.10)',
                'color:inherit',
                'font-size:12px',
                'font-family:"AgPersianFont","Vazirmatn","Segoe UI",sans-serif',
                'direction:rtl',
                'cursor:pointer',
                'box-sizing:border-box',
              ].join(';'),
              [h('span', null, '⇄ راست‌چین فارسی'), statusDot],
              { id: SETTINGS_BTN_ID, type: 'button' }
            );
            settingsBtn._statusEl = statusDot;
          } else {
            const statusSpan = h('span', 'font-size:11px;opacity:0.8;', '');
            const openBtn = h(
              'button',
              'padding:5px 12px;border-radius:7px;border:1px solid rgba(56,189,248,0.45);background:rgba(2,132,199,0.22);color:inherit;font-size:11px;font-family:inherit;cursor:pointer;',
              'تنظیمات فارسی',
              { type: 'button' }
            );
            settingsBtn = h(
              'div',
              [
                'display:flex',
                'align-items:center',
                'justify-content:space-between',
                'gap:12px',
                'margin-top:16px',
                'padding:12px 14px',
                'border-radius:10px',
                'border:1px solid rgba(148,163,184,0.25)',
                'background:rgba(15,23,42,0.35)',
                'direction:rtl',
                'text-align:right',
                'font-family:"AgPersianFont","Vazirmatn","Segoe UI",sans-serif',
                'box-sizing:border-box',
              ].join(';'),
              [
                h('div', null, [
                  h('div', 'font-weight:600;font-size:12px;', '⇄ راست‌چین فارسی (Persian RTL)'),
                  statusSpan,
                ]),
                openBtn,
              ],
              { id: SETTINGS_BTN_ID }
            );
            settingsBtn._statusEl = statusSpan;
          }

          settingsBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            togglePanel();
          });
          container.appendChild(settingsBtn);
        }

        if (settingsBtn._statusEl) {
          if (mode === 'sidebar') {
            settingsBtn._statusEl.textContent = state.enabled ? 'فعال' : 'خاموش';
            settingsBtn._statusEl.style.background = state.enabled
              ? 'rgba(2,132,199,0.25)'
              : 'rgba(148,163,184,0.2)';
            settingsBtn._statusEl.style.color = state.enabled ? '#38bdf8' : 'inherit';
          } else {
            settingsBtn._statusEl.textContent = state.enabled
              ? `فعال • فونت: ${state.faFont || 'Vazirmatn'} (Alt+R)`
              : 'غیرفعال (Alt+R)';
          }
        }
      } else if (settingsBtn) {
        settingsBtn.remove();
      }

      const menuEl = findSettingsMenu();
      let menuBtn = document.getElementById(MENU_ITEM_ID);
      if (menuEl) {
        if (!menuBtn || !menuEl.contains(menuBtn)) {
          if (menuBtn) menuBtn.remove();
          menuBtn = h(
            'button',
            [
              'display:flex',
              'align-items:center',
              'justify-content:space-between',
              'gap:8px',
              'width:100%',
              'padding:6px 10px',
              'border:none',
              'border-radius:6px',
              'background:transparent',
              'color:inherit',
              'font-size:12px',
              'font-family:"AgPersianFont","Vazirmatn","Segoe UI",sans-serif',
              'direction:rtl',
              'text-align:right',
              'cursor:pointer',
              'box-sizing:border-box',
            ].join(';'),
            '',
            { id: MENU_ITEM_ID, type: 'button', role: 'menuitem' }
          );
          menuBtn.addEventListener('mouseenter', () => {
            menuBtn.style.background = 'rgba(56,189,248,0.14)';
          });
          menuBtn.addEventListener('mouseleave', () => {
            menuBtn.style.background = 'transparent';
          });
          menuBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            togglePanel();
          });
          menuEl.appendChild(menuBtn);
        }
        menuBtn.textContent = state.enabled
          ? '⇄ تنظیمات راست‌چین فارسی (فعال)'
          : '⇄ تنظیمات راست‌چین فارسی (خاموش)';
      } else if (menuBtn) {
        menuBtn.remove();
      }
    }

    function refreshTriggerUI() {
      const statusBar =
        document.querySelector('.part.statusbar .right-items') ||
        document.querySelector('.part.statusbar .items-container.right-items') ||
        document.querySelector('[id="workbench.parts.statusbar"] .right-items') ||
        document.querySelector('.part.statusbar');

      let btn = document.getElementById(TRIGGER_ID);
      if (statusBar) {
        if (!btn || btn.parentElement !== statusBar) {
          if (btn) btn.remove();
          btn = h(
            'a',
            'cursor:pointer;padding:0 8px;display:inline-flex;align-items:center;font-size:11px;height:100%;user-select:none;text-decoration:none;white-space:nowrap;',
            '',
            { id: TRIGGER_ID, href: '#', className: 'statusbar-item right' }
          );
          btn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            togglePanel();
          });
          statusBar.prepend(btn);
        }
        btn.textContent = state.enabled ? '⇄ فارسی: روشن' : '⇄ فارسی: خاموش';
        btn.style.color = state.enabled ? '#38bdf8' : 'inherit';
        btn.title = 'تنظیمات راست‌چین فارسی (کلیک برای تنظیمات، Alt+R برای تغییر وضعیت)';
        return;
      }

      // Antigravity Desktop: remove bottom-left floating pill so it never overlaps Settings,
      // and integrate the trigger inside the Settings UI instead.
      if (btn) {
        btn.remove();
      }
      syncSettingsIntegration();
    }

    document.addEventListener('click', (e) => {
      const panel = document.getElementById(PANEL_ID);
      const trigger = document.getElementById(TRIGGER_ID);
      const settingsBtn = document.getElementById(SETTINGS_BTN_ID);
      const menuBtn = document.getElementById(MENU_ITEM_ID);
      if (panel && panel.style.display === 'block') {
        if (panel.contains(e.target)) return;
        if (trigger && (trigger === e.target || trigger.contains(e.target))) return;
        if (settingsBtn && (settingsBtn === e.target || settingsBtn.contains(e.target))) return;
        if (menuBtn && (menuBtn === e.target || menuBtn.contains(e.target))) return;
        panel.style.display = 'none';
      }
    });

    if (document.body) {
      runFullSync();
    } else {
      document.addEventListener('DOMContentLoaded', runFullSync, { once: true });
    }
    // Re-check periodically during initial SPA hydration for statusbar / iframe mounts
    setTimeout(runFullSync, 700);
    setTimeout(runFullSync, 2200);
  }

  const exportsObj = {
    LRI,
    PDI,
    DEFAULT_CONFIG,
    sanitizeConfig,
    hasPersian,
    stripBidiIsolates,
    detectBlockDir,
    isolateMixedBidi,
    buildCss,
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = exportsObj;
  }
  if (typeof window !== 'undefined' && typeof document !== 'undefined') {
    window.__agPersianRtl = exportsObj;
    mountBrowserRuntime();
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
