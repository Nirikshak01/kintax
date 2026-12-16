import type {
  AstArgument,
  AstArrayLiteral,
  AstCallExpr,
  AstObjectLiteral,
  AstObjectProperty,
  AstStatement,
  AstValue,
  ParseDiagnostic,
  ParsedProgram,
  SourceSpan,
} from "./types";

type TokenKind =
  | "IDENT"
  | "STRING"
  | "NUMBER"
  | "DURATION"
  | "LPAREN"
  | "RPAREN"
  | "LBRACKET"
  | "RBRACKET"
  | "LBRACE"
  | "RBRACE"
  | "EQUALS"
  | "COLON"
  | "COMMA"
  | "SEMICOLON"
  | "DOT"
  | "NEWLINE"
  | "UNKNOWN"
  | "EOF";

export interface Token {
  kind: TokenKind;
  value: string;
  numValue?: number;
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  offset: number;
  endOffset: number;
  unterminated?: boolean;
  invalidUnit?: string;
}

function isIdentStart(ch: string): boolean {
  return /[A-Za-z_]/.test(ch);
}

function isIdentPart(ch: string): boolean {
  return /[A-Za-z0-9_-]/.test(ch);
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

/**
 * Deterministic, non-throwing tokenizer for OpenUI Lang v2.
 */
export function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const len = input.length;

  const advance = (count = 1): void => {
    for (let k = 0; k < count && i < len; k++) {
      if (input[i] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };

  while (i < len) {
    const ch = input[i];

    // Horizontal whitespace
    if (ch === " " || ch === "\t" || ch === "\r") {
      advance();
      continue;
    }

    // Newline
    if (ch === "\n") {
      const startLine = line;
      const startCol = col;
      const startOffset = i;
      advance();
      tokens.push({
        kind: "NEWLINE",
        value: "\n",
        line: startLine,
        col: startCol,
        endLine: line,
        endCol: col,
        offset: startOffset,
        endOffset: i,
      });
      continue;
    }

    // Line comments: # ... or // ...
    if (ch === "#" || (ch === "/" && input[i + 1] === "/")) {
      while (i < len && input[i] !== "\n") {
        advance();
      }
      continue;
    }

    // Block comments: /* ... */
    if (ch === "/" && input[i + 1] === "*") {
      advance(2);
      while (i < len && !(input[i] === "*" && input[i + 1] === "/")) {
        advance();
      }
      if (i < len) advance(2);
      continue;
    }

    const startLine = line;
    const startCol = col;
    const startOffset = i;

    // Single-char punctuation
    const singleMap: Record<string, TokenKind> = {
      "(": "LPAREN",
      ")": "RPAREN",
      "[": "LBRACKET",
      "]": "RBRACKET",
      "{": "LBRACE",
      "}": "RBRACE",
      "=": "EQUALS",
      ":": "COLON",
      ",": "COMMA",
      ";": "SEMICOLON",
      ".": "DOT",
    };

    if (singleMap[ch] && !(ch === "." && isDigit(input[i + 1] ?? ""))) {
      advance();
      tokens.push({
        kind: singleMap[ch],
        value: ch,
        line: startLine,
        col: startCol,
        endLine: line,
        endCol: col,
        offset: startOffset,
        endOffset: i,
      });
      continue;
    }

    // String literals ("..." or '...')
    if (ch === '"' || ch === "'") {
      const quote = ch;
      advance();
      let str = "";
      let terminated = false;

      while (i < len) {
        const c = input[i];
        if (c === "\\") {
          advance();
          if (i < len) {
            const esc = input[i];
            if (esc === "n") str += "\n";
            else if (esc === "t") str += "\t";
            else if (esc === "r") str += "\r";
            else str += esc;
            advance();
          }
          continue;
        }
        if (c === quote) {
          advance();
          terminated = true;
          break;
        }
        str += c;
        advance();
      }

      tokens.push({
        kind: "STRING",
        value: str,
        line: startLine,
        col: startCol,
        endLine: line,
        endCol: col,
        offset: startOffset,
        endOffset: i,
        unterminated: !terminated,
      });
      continue;
    }

    // Numbers & Durations (including optional leading '-' followed by digit or '.')
    const isNegativeNum =
      ch === "-" &&
      (isDigit(input[i + 1] ?? "") ||
        (input[i + 1] === "." && isDigit(input[i + 2] ?? "")));
    const isPositiveNum =
      isDigit(ch) || (ch === "." && isDigit(input[i + 1] ?? ""));

    if (isNegativeNum || isPositiveNum) {
      let rawNum = "";
      if (ch === "-") {
        rawNum += "-";
        advance();
      }
      let seenDot = false;
      while (i < len) {
        const c = input[i];
        if (isDigit(c)) {
          rawNum += c;
          advance();
        } else if (c === "." && !seenDot && isDigit(input[i + 1] ?? "")) {
          seenDot = true;
          rawNum += c;
          advance();
        } else {
          break;
        }
      }

      // Check for duration or unit suffix immediately following the number
      let suffix = "";
      while (i < len && /[A-Za-z]/.test(input[i])) {
        suffix += input[i];
        advance();
      }

      const numeric = Number(rawNum);
      if (suffix === "s") {
        tokens.push({
          kind: "DURATION",
          value: `${rawNum}s`,
          numValue: numeric,
          line: startLine,
          col: startCol,
          endLine: line,
          endCol: col,
          offset: startOffset,
          endOffset: i,
        });
      } else if (suffix === "ms") {
        tokens.push({
          kind: "DURATION",
          value: `${rawNum}ms`,
          numValue: numeric / 1000,
          line: startLine,
          col: startCol,
          endLine: line,
          endCol: col,
          offset: startOffset,
          endOffset: i,
        });
      } else if (suffix.length > 0) {
        tokens.push({
          kind: "NUMBER",
          value: `${rawNum}${suffix}`,
          numValue: numeric,
          line: startLine,
          col: startCol,
          endLine: line,
          endCol: col,
          offset: startOffset,
          endOffset: i,
          invalidUnit: suffix,
        });
      } else {
        tokens.push({
          kind: "NUMBER",
          value: rawNum,
          numValue: numeric,
          line: startLine,
          col: startCol,
          endLine: line,
          endCol: col,
          offset: startOffset,
          endOffset: i,
        });
      }
      continue;
    }

    // Identifiers (note: hyphen allowed inside identifier only if not followed by number/EOF in weird ways; allow kebab-case idents like s-1? Better: only [A-Za-z0-9_], because '-' could be minus)
    if (isIdentStart(ch)) {
      let ident = "";
      while (i < len && /[A-Za-z0-9_]/.test(input[i])) {
        ident += input[i];
        advance();
      }
      tokens.push({
        kind: "IDENT",
        value: ident,
        line: startLine,
        col: startCol,
        endLine: line,
        endCol: col,
        offset: startOffset,
        endOffset: i,
      });
      continue;
    }

    // Unknown single character
    advance();
    tokens.push({
      kind: "UNKNOWN",
      value: ch,
      line: startLine,
      col: startCol,
      endLine: line,
      endCol: col,
      offset: startOffset,
      endOffset: i,
    });
  }

  tokens.push({
    kind: "EOF",
    value: "",
    line,
    col,
    endLine: line,
    endCol: col,
    offset: len,
    endOffset: len,
  });

  return tokens;
}

class StreamingIncompleteError extends Error {
  constructor() {
    super("STREAMING_INCOMPLETE");
  }
}

class Parser {
  private readonly tokens: Token[];
  private readonly source: string;
  private pos = 0;
  public diagnostics: ParseDiagnostic[] = [];
  public isStreamingPartial = false;
  public droppedTrailingFragment?: string;

  constructor(tokens: Token[], source: string) {
    this.tokens = tokens;
    this.source = source;
  }

  private peek(offset = 0): Token {
    const idx = Math.min(this.pos + offset, this.tokens.length - 1);
    return this.tokens[idx];
  }

  private next(): Token {
    const tok = this.peek();
    if (this.pos < this.tokens.length - 1) {
      this.pos++;
    }
    return tok;
  }

  private skipNewlines(): void {
    while (this.peek().kind === "NEWLINE" || this.peek().kind === "SEMICOLON") {
      this.next();
    }
  }

  private skipNewlinesOnly(): void {
    while (this.peek().kind === "NEWLINE") {
      this.next();
    }
  }

  private makeSpan(start: Token, end: Token): SourceSpan {
    return {
      startLine: start.line,
      startCol: start.col,
      endLine: end.endLine,
      endCol: end.endCol,
    };
  }

  private addError(code: string, message: string, tok: Token): void {
    this.diagnostics.push({
      severity: "error",
      code,
      message,
      line: tok.line,
      column: tok.col,
    });
  }

  private addWarning(code: string, message: string, tok: Token): void {
    this.diagnostics.push({
      severity: "warning",
      code,
      message,
      line: tok.line,
      column: tok.col,
    });
  }

  public parseProgram(): AstStatement[] {
    const statements: AstStatement[] = [];

    while (true) {
      this.skipNewlines();
      const tok = this.peek();
      if (tok.kind === "EOF") {
        break;
      }

      const stmtStartPos = this.pos;
      const stmtStartOffset = tok.offset;

      try {
        const stmt = this.parseStatement();
        if (stmt) {
          statements.push(stmt);
        }
      } catch (err) {
        if (err instanceof StreamingIncompleteError) {
          this.isStreamingPartial = true;
          this.droppedTrailingFragment = this.source
            .slice(stmtStartOffset)
            .trim();
          this.pos = this.tokens.length - 1;
          break;
        }
        // Recover to next statement line on unexpected error
        this.pos = Math.max(this.pos, stmtStartPos + 1);
        this.recoverToNextStatement();
      }
    }

    return statements;
  }

  private recoverToNextStatement(): void {
    while (
      this.peek().kind !== "EOF" &&
      this.peek().kind !== "NEWLINE" &&
      this.peek().kind !== "SEMICOLON"
    ) {
      this.next();
    }
  }

  private parseStatement(): AstStatement | null {
    const startTok = this.peek();

    if (startTok.kind !== "IDENT") {
      this.addError(
        "UNEXPECTED_STATEMENT_START",
        `Expected identifier or component call, found '${startTok.value || startTok.kind}'`,
        startTok
      );
      this.recoverToNextStatement();
      return null;
    }

    // Check if it's a declaration: `ident = expr`
    if (this.peek(1).kind === "EQUALS") {
      const idTok = this.next(); // IDENT
      this.next(); // EQUALS

      // Allow newline after '=' before value? Usually same line, skip spaces only,
      // but allow newline if next is value. If EOF immediately after '=', streaming partial!
      if (this.peek().kind === "EOF") {
        throw new StreamingIncompleteError();
      }
      if (this.peek().kind === "NEWLINE") {
        // Look ahead to see if next non-newline is EOF
        let look = 1;
        while (this.peek(look).kind === "NEWLINE") look++;
        if (this.peek(look).kind === "EOF") {
          throw new StreamingIncompleteError();
        }
        this.skipNewlinesOnly();
      }

      const expr = this.parseValue(true);
      if (!expr) {
        // Syntax error right after '=' (e.g. `broken === syntax`)
        this.recoverToNextStatement();
        return null;
      }

      // If this was a bare ref at EOF with no trailing newline (e.g. `s2 = Sc`),
      // and it has no call parens, treat it as streaming partial if it sits at EOF
      if (
        expr.kind === "ref" &&
        this.peek().kind === "EOF" &&
        !this.source.endsWith("\n")
      ) {
        //Wait: could `s2 = s1` be valid? Usually declarations are `s2 = Scene(...)` or literal.
        // If `expr.name` starts with uppercase (like `Sc` for `Scene`), it's definitely mid-stream!
        if (/^[A-Z]/.test(expr.name)) {
          throw new StreamingIncompleteError();
        }
      }

      return {
        kind: "declaration",
        id: idTok.value,
        expr,
        span: this.makeSpan(idTok, this.tokens[Math.max(0, this.pos - 1)]),
      };
    }

    // Standalone call expression like `Video(...)` without `root = `
    if (this.peek(1).kind === "LPAREN") {
      const expr = this.parseValue(true);
      if (!expr) {
        this.recoverToNextStatement();
        return null;
      }
      return {
        kind: "expression",
        expr,
        span: expr.span,
      };
    }

    // Bare identifier at EOF without newline -> mid-stream typing (e.g. `s2` or `Vid`)
    if (this.peek(1).kind === "EOF" && !this.source.endsWith("\n")) {
      throw new StreamingIncompleteError();
    }

    this.addError(
      "INVALID_STATEMENT",
      `Expected '=' or '(' after identifier '${startTok.value}'`,
      startTok
    );
    this.recoverToNextStatement();
    return null;
  }

  private parseValue(topLevel = false): AstValue | null {
    const tok = this.peek();

    if (tok.kind === "EOF") {
      throw new StreamingIncompleteError();
    }

    if (tok.kind === "STRING") {
      this.next();
      if (tok.unterminated) {
        throw new StreamingIncompleteError();
      }
      return {
        kind: "string",
        value: tok.value,
        span: this.makeSpan(tok, tok),
      };
    }

    if (tok.kind === "DURATION") {
      this.next();
      return {
        kind: "duration",
        seconds: tok.numValue ?? 0,
        raw: tok.value,
        span: this.makeSpan(tok, tok),
      };
    }

    if (tok.kind === "NUMBER") {
      this.next();
      if (tok.invalidUnit) {
        this.addWarning(
          "INVALID_NUMERIC_UNIT",
          `Unsupported unit '${tok.invalidUnit}' on '${tok.value}'. Use semantic tokens or durations ('s'/'ms') instead of pixel units.`,
          tok
        );
      }
      return {
        kind: "number",
        value: tok.numValue ?? 0,
        span: this.makeSpan(tok, tok),
      };
    }

    if (tok.kind === "LBRACKET") {
      return this.parseArray();
    }

    if (tok.kind === "LBRACE") {
      return this.parseObject();
    }

    if (tok.kind === "IDENT") {
      if (tok.value === "true" || tok.value === "false") {
        this.next();
        return {
          kind: "boolean",
          value: tok.value === "true",
          span: this.makeSpan(tok, tok),
        };
      }

      if (this.peek(1).kind === "LPAREN") {
        return this.parseCall();
      }

      this.next();
      return {
        kind: "ref",
        name: tok.value,
        span: this.makeSpan(tok, tok),
      };
    }

    if (topLevel && (tok.kind === "NEWLINE" || tok.kind === "SEMICOLON")) {
      throw new StreamingIncompleteError();
    }

    this.addError(
      "UNEXPECTED_TOKEN",
      `Unexpected token '${tok.value || tok.kind}'`,
      tok
    );
    return null;
  }

  private parseCall(): AstCallExpr {
    const calleeTok = this.next(); // IDENT
    this.next(); // LPAREN
    const args: AstArgument[] = [];

    while (true) {
      this.skipNewlinesOnly();
      const curr = this.peek();

      if (curr.kind === "EOF") {
        throw new StreamingIncompleteError();
      }

      if (curr.kind === "RPAREN") {
        const endTok = this.next();
        return {
          kind: "call",
          callee: calleeTok.value,
          args,
          span: this.makeSpan(calleeTok, endTok),
        };
      }

      const argStart = curr;
      let argName: string | undefined;

      // Named argument: `name=value`
      if (curr.kind === "IDENT" && this.peek(1).kind === "EQUALS") {
        argName = this.next().value;
        this.next(); // '='
        this.skipNewlinesOnly();
        if (this.peek().kind === "EOF") {
          throw new StreamingIncompleteError();
        }
      }

      const val = this.parseValue(false);
      if (val) {
        args.push({
          name: argName,
          value: val,
          span: this.makeSpan(argStart, val ? this.tokens[this.pos - 1] : argStart),
        });
      } else {
        // Error recovery inside argument list: skip to next comma, newline, or RPAREN
        while (
          this.peek().kind !== "COMMA" &&
          this.peek().kind !== "RPAREN" &&
          this.peek().kind !== "NEWLINE" &&
          this.peek().kind !== "EOF"
        ) {
          this.next();
        }
        if (this.peek().kind === "EOF") {
          throw new StreamingIncompleteError();
        }
      }

      this.skipNewlinesOnly();
      if (this.peek().kind === "COMMA") {
        this.next();
        continue;
      }
      if (this.peek().kind === "RPAREN") {
        continue;
      }
      if (this.peek().kind === "EOF") {
        throw new StreamingIncompleteError();
      }

      // Recover if missing comma between args on same/next line
      if (
        this.peek().kind === "IDENT" ||
        this.peek().kind === "STRING" ||
        this.peek().kind === "NUMBER" ||
        this.peek().kind === "DURATION" ||
        this.peek().kind === "LBRACKET"
      ) {
        this.addWarning(
          "MISSING_COMMA",
          `Expected ',' between arguments in '${calleeTok.value}(...)'`,
          this.peek()
        );
        continue;
      }

      this.addError(
        "EXPECTED_COMMA_OR_RPAREN",
        `Expected ',' or ')' in '${calleeTok.value}(...)', found '${this.peek().value || this.peek().kind}'`,
        this.peek()
      );
      this.next();
    }
  }

  private parseArray(): AstArrayLiteral {
    const startTok = this.next(); // LBRACKET
    const elements: AstValue[] = [];

    while (true) {
      this.skipNewlinesOnly();
      const curr = this.peek();

      if (curr.kind === "EOF") {
        throw new StreamingIncompleteError();
      }

      if (curr.kind === "RBRACKET") {
        const endTok = this.next();
        return {
          kind: "array",
          elements,
          span: this.makeSpan(startTok, endTok),
        };
      }

      const val = this.parseValue(false);
      if (val) {
        elements.push(val);
      } else {
        while (
          this.peek().kind !== "COMMA" &&
          this.peek().kind !== "RBRACKET" &&
          this.peek().kind !== "NEWLINE" &&
          this.peek().kind !== "EOF"
        ) {
          this.next();
        }
        if (this.peek().kind === "EOF") {
          throw new StreamingIncompleteError();
        }
      }

      this.skipNewlinesOnly();
      if (this.peek().kind === "COMMA") {
        this.next();
        continue;
      }
      if (this.peek().kind === "RBRACKET") {
        continue;
      }
      if (this.peek().kind === "EOF") {
        throw new StreamingIncompleteError();
      }

      // Allow newline-separated elements with warning or continue
      if (
        this.peek().kind === "IDENT" ||
        this.peek().kind === "STRING" ||
        this.peek().kind === "NUMBER" ||
        this.peek().kind === "DURATION" ||
        this.peek().kind === "LBRACKET" ||
        this.peek().kind === "LBRACE"
      ) {
        continue;
      }

      this.addError(
        "EXPECTED_COMMA_OR_RBRACKET",
        `Expected ',' or ']' in array, found '${this.peek().value || this.peek().kind}'`,
        this.peek()
      );
      this.next();
    }
  }

  private parseObject(): AstObjectLiteral {
    const startTok = this.next(); // LBRACE
    const properties: AstObjectProperty[] = [];

    while (true) {
      this.skipNewlinesOnly();
      const curr = this.peek();

      if (curr.kind === "EOF") {
        throw new StreamingIncompleteError();
      }

      if (curr.kind === "RBRACE") {
        const endTok = this.next();
        return {
          kind: "object",
          properties,
          span: this.makeSpan(startTok, endTok),
        };
      }

      let keyTok: Token | null = null;
      if (curr.kind === "IDENT" || curr.kind === "STRING") {
        keyTok = this.next();
      } else {
        this.addError(
          "EXPECTED_OBJECT_KEY",
          `Expected property name in object literal, found '${curr.value || curr.kind}'`,
          curr
        );
        this.next();
        continue;
      }

      if (this.peek().kind === "COLON" || this.peek().kind === "EQUALS") {
        this.next();
      } else {
        this.addError(
          "EXPECTED_COLON_OR_EQUALS",
          `Expected ':' or '=' after property '${keyTok.value}'`,
          this.peek()
        );
      }

      this.skipNewlinesOnly();
      const val = this.parseValue(false);
      if (val) {
        properties.push({
          key: keyTok.value,
          value: val,
          span: this.makeSpan(keyTok, this.tokens[this.pos - 1]),
        });
      }

      this.skipNewlinesOnly();
      if (this.peek().kind === "COMMA") {
        this.next();
      } else if (this.peek().kind === "RBRACE") {
        continue;
      } else if (this.peek().kind === "EOF") {
        throw new StreamingIncompleteError();
      }
    }
  }
}

/**
 * Streaming-safe OpenUI Lang v2 parser.
 * Never throws; gracefully drops an incomplete trailing fragment during LLM streaming
 * and recovers from mid-file syntax errors with structured diagnostics.
 */
export function parseOpenUI(source: string): ParsedProgram {
  if (!source || !source.trim()) {
    return {
      statements: [],
      diagnostics: [],
      isStreamingPartial: false,
    };
  }

  const tokens = tokenize(source);
  const parser = new Parser(tokens, source);
  const statements = parser.parseProgram();

  return {
    statements,
    diagnostics: parser.diagnostics,
    isStreamingPartial: parser.isStreamingPartial,
    droppedTrailingFragment: parser.droppedTrailingFragment,
  };
}
