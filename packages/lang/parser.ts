import {
  autoClose,
  createParser,
  createStreamingParser,
  isElementNode,
  parseExpression,
  split,
  tokenize,
  type ASTNode,
  type ElementNode,
  type ParseResult,
  type StreamParser,
} from "@openuidev/lang-core";
import { kintaxLibrary } from "./library";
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

export type Token = ReturnType<typeof tokenize>[number];
export { createStreamingParser, tokenize };

const ZERO_SPAN: SourceSpan = {
  startLine: 1,
  startCol: 1,
  endLine: 1,
  endCol: 1,
};

let cachedSchema: ReturnType<typeof kintaxLibrary.toJSONSchema> | null = null;
let cachedParser: ReturnType<typeof createParser> | null = null;

function getLibrarySchema() {
  if (!cachedSchema) {
    cachedSchema = kintaxLibrary.toJSONSchema();
  }
  return cachedSchema;
}

function getCoreParser() {
  if (!cachedParser) {
    cachedParser = createParser(getLibrarySchema(), "Video");
  }
  return cachedParser;
}

function strLit(value: string): AstValue {
  return { kind: "string", value, span: ZERO_SPAN };
}

function numLit(value: number): AstValue {
  return { kind: "number", value, span: ZERO_SPAN };
}

function boolLit(value: boolean): AstValue {
  return { kind: "boolean", value, span: ZERO_SPAN };
}

function callLit(
  callee: string,
  args: AstArgument[],
  statementId?: string
): AstCallExpr {
  return { kind: "call", callee, args, statementId, span: ZERO_SPAN };
}

function arrLit(elements: AstValue[]): AstArrayLiteral {
  return { kind: "array", elements, span: ZERO_SPAN };
}

function jsValueToAst(value: unknown): AstValue {
  if (isElementNode(value)) {
    return elementNodeToAstCall(value);
  }
  if (Array.isArray(value)) {
    return {
      kind: "array",
      elements: value
        .filter((v) => v !== undefined && v !== null)
        .map((v) => jsValueToAst(v)),
      span: ZERO_SPAN,
    };
  }
  if (value !== null && typeof value === "object") {
    const properties: AstObjectProperty[] = [];
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined) continue;
      properties.push({
        key: k,
        value: jsValueToAst(v),
        span: ZERO_SPAN,
      });
    }
    const obj: AstObjectLiteral = {
      kind: "object",
      properties,
      span: ZERO_SPAN,
    };
    return obj;
  }
  if (typeof value === "number") {
    return numLit(value);
  }
  if (typeof value === "boolean") {
    return boolLit(value);
  }
  if (typeof value === "string") {
    return strLit(value);
  }
  return strLit("");
}

function elementNodeToAstCall(el: ElementNode): AstCallExpr {
  const args: AstArgument[] = [];
  for (const [key, val] of Object.entries(el.props)) {
    if (val === undefined || val === null) continue;
    if (
      key === "opts" &&
      typeof val === "object" &&
      !Array.isArray(val) &&
      !isElementNode(val)
    ) {
      for (const [optKey, optVal] of Object.entries(
        val as Record<string, unknown>
      )) {
        if (optVal === undefined || optVal === null) continue;
        args.push({
          name: optKey,
          value: jsValueToAst(optVal),
          span: ZERO_SPAN,
        });
      }
    } else {
      args.push({
        name: key,
        value: jsValueToAst(val),
        span: ZERO_SPAN,
      });
    }
  }

  return callLit(el.typeName, args, el.statementId);
}

function makePlaceholderSceneAst(sceneName: string): AstCallExpr {
  return callLit(
    "Scene",
    [
      { name: "duration", value: numLit(2.2), span: ZERO_SPAN },
      { name: "__isPlaceholder", value: boolLit(true), span: ZERO_SPAN },
      { name: "transition", value: strLit("fade"), span: ZERO_SPAN },
      { name: "transitionDuration", value: numLit(0.3), span: ZERO_SPAN },
      {
        name: "children",
        value: arrLit([
          callLit("Backdrop", [
            { name: "variant", value: strLit("grid"), span: ZERO_SPAN },
          ]),
          callLit("CenterStack", [
            { name: "gap", value: strLit("md"), span: ZERO_SPAN },
            {
              name: "children",
              value: arrLit([
                callLit("Badge", [
                  { name: "text", value: strLit("STREAMING SCENE"), span: ZERO_SPAN },
                  { name: "tone", value: strLit("accent"), span: ZERO_SPAN },
                  { name: "enter", value: strLit("none"), span: ZERO_SPAN },
                ]),
                callLit("KineticText", [
                  {
                    name: "text",
                    value: strLit(`Waiting for ${sceneName}...`),
                    span: ZERO_SPAN,
                  },
                  { name: "variant", value: strLit("title"), span: ZERO_SPAN },
                  { name: "enter", value: strLit("none"), span: ZERO_SPAN },
                ]),
              ]),
              span: ZERO_SPAN,
            },
          ]),
        ]),
        span: ZERO_SPAN,
      },
    ],
    sceneName
  );
}

interface RawProgramInspection {
  declaredIds: Set<string>;
  sceneSlotRefs: Array<{ kind: "ref"; name: string } | { kind: "inline" }>;
}

function inspectRawProgram(source: string): RawProgramInspection {
  const declaredIds = new Set<string>();
  const sceneSlotRefs: Array<
    { kind: "ref"; name: string } | { kind: "inline" }
  > = [];

  if (!source.trim()) {
    return { declaredIds, sceneSlotRefs };
  }

  try {
    const { text } = autoClose(source.trim());
    const stmts = split(tokenize(text));
    let rootExpr: ASTNode | null = null;

    for (const stmt of stmts) {
      declaredIds.add(stmt.id);
      const expr = parseExpression(stmt.tokens);
      if (stmt.id === "root") {
        rootExpr = expr;
      } else if (!rootExpr && expr.k === "Comp" && expr.name === "Video") {
        rootExpr = expr;
      }
    }

    if (rootExpr && rootExpr.k === "Comp" && rootExpr.name === "Video") {
      // Scene array is positional arg index 2: Video(aspect, theme, scenes, opts?)
      const scenesArg =
        rootExpr.args[2] ??
        rootExpr.args.find((a) => a.k === "Arr");
      if (scenesArg && scenesArg.k === "Arr") {
        for (const el of scenesArg.els) {
          if (el.k === "Ref") {
            sceneSlotRefs.push({ kind: "ref", name: el.n });
          } else if (el.k === "Comp" && el.name === "Scene") {
            sceneSlotRefs.push({ kind: "inline" });
          }
        }
      }
    }
  } catch {
    // Non-throwing fallback
  }

  return { declaredIds, sceneSlotRefs };
}

function mapCoreErrorCode(code: string): string {
  switch (code) {
    case "unknown-component":
      return "UNKNOWN_COMPONENT";
    case "no-root":
      return "NO_VIDEO_FOUND";
    case "type-mismatch":
      return "TYPE_MISMATCH";
    case "missing-required":
      return "MISSING_REQUIRED";
    case "null-required":
      return "NULL_REQUIRED";
    case "excess-args":
      return "EXCESS_ARGS";
    default:
      return code.toUpperCase().replace(/-/g, "_");
  }
}

export function isRule5Valid(
  coreResult: ParseResult,
  extraErrors: readonly { severity?: string }[] = []
): boolean {
  return (
    coreResult.root !== null &&
    coreResult.meta.errors.filter((e) => e.severity !== "warning").length === 0 &&
    coreResult.meta.unresolved.length === 0 &&
    extraErrors.filter((e) => (e.severity ?? "error") === "error").length === 0
  );
}

/**
 * Adapts an @openuidev/lang-core ParseResult into the ParsedProgram AST
 * consumed by compiler.ts.
 */
export function adaptCoreParseResult(
  source: string,
  coreResult: ParseResult,
  streaming = false
): ParsedProgram {
  if (!source || !source.trim()) {
    return {
      statements: [],
      diagnostics: [],
      isStreamingPartial: false,
      unresolved: [],
      orphaned: [],
      hasRoot: false,
    };
  }

  const inspection = inspectRawProgram(source);
  const diagnostics: ParseDiagnostic[] = [];

  for (const err of coreResult.meta.errors) {
    // During active streaming before `root` or first statement completes, avoid noisy no-root spam
    if (streaming && err.code === "no-root" && coreResult.meta.statementCount === 0) {
      continue;
    }
    diagnostics.push({
      severity: err.severity === "warning" ? "warning" : "error",
      code: mapCoreErrorCode(err.code),
      message: err.statementId
        ? `[${err.statementId}] ${err.message}`
        : err.message,
      line: 1,
      column: 1,
    });
  }

  const unresolved = [...coreResult.meta.unresolved];
  const unresolvedSet = new Set(unresolved);
  const orphaned = [...coreResult.meta.orphaned];

  // Surface unresolved references as errors in final validation (Rule 5).
  // If an unresolved name was declared in source, it failed due to a reference cycle.
  if (!streaming) {
    for (const name of unresolved) {
      const isCycle = inspection.declaredIds.has(name);
      diagnostics.push({
        severity: "error",
        code: isCycle ? "CIRCULAR_REFERENCE" : "UNRESOLVED_REFERENCE",
        message: isCycle
          ? `Circular reference detected for identifier '${name}'`
          : `Undefined identifier '${name}'`,
        line: 1,
        column: 1,
      });
    }
  }

  const statements: AstStatement[] = [];

  if (coreResult.root) {
    const rootCall = elementNodeToAstCall(coreResult.root);

    // During Studio streaming, synthesize clean placeholder scenes for unresolved
    // scene slots in `Video(..., [s1, s2, ...])` so the timeline draws progressively.
    if (
      streaming &&
      rootCall.callee === "Video" &&
      inspection.sceneSlotRefs.length > 0 &&
      unresolved.length > 0
    ) {
      const scenesArg = rootCall.args.find((a) => a.name === "scenes");
      const resolvedScenes =
        scenesArg && scenesArg.value.kind === "array"
          ? scenesArg.value.elements
          : [];

      const byId = new Map<string, AstValue>();
      const inlineQueue: AstValue[] = [];
      for (const sc of resolvedScenes) {
        if (sc.kind === "call" && sc.statementId) {
          byId.set(sc.statementId, sc);
        } else {
          inlineQueue.push(sc);
        }
      }

      const mergedScenes: AstValue[] = [];
      for (const slot of inspection.sceneSlotRefs) {
        if (slot.kind === "ref") {
          const existing = byId.get(slot.name);
          if (existing) {
            mergedScenes.push(existing);
          } else if (unresolvedSet.has(slot.name)) {
            mergedScenes.push(makePlaceholderSceneAst(slot.name));
          }
        } else {
          const nextInline = inlineQueue.shift();
          if (nextInline) mergedScenes.push(nextInline);
        }
      }

      if (scenesArg) {
        scenesArg.value = arrLit(mergedScenes);
      } else {
        rootCall.args.push({
          name: "scenes",
          value: arrLit(mergedScenes),
          span: ZERO_SPAN,
        });
      }
    }

    statements.push({
      kind: "declaration",
      id: coreResult.root.statementId ?? "root",
      expr: rootCall,
      span: ZERO_SPAN,
    });
  }

  return {
    statements,
    diagnostics,
    isStreamingPartial: streaming || coreResult.meta.incomplete,
    unresolved,
    orphaned,
    hasRoot: coreResult.root !== null,
  };
}

export interface OpenUIParseBundle {
  coreResult: ParseResult;
  program: ParsedProgram;
}

/**
 * Parses an OpenUI Lang source using @openuidev/lang-core's schema-driven parser
 * and returns both the raw ParseResult and adapted ParsedProgram AST.
 */
export function parseOpenUIWithCore(source: string): OpenUIParseBundle {
  if (!source || !source.trim()) {
    const emptyCore: ParseResult = {
      root: null,
      meta: {
        incomplete: false,
        unresolved: [],
        orphaned: [],
        statementCount: 0,
        errors: [],
      },
      stateDeclarations: {},
      queryStatements: [],
      mutationStatements: [],
    };
    return {
      coreResult: emptyCore,
      program: adaptCoreParseResult(source, emptyCore, false),
    };
  }

  const coreResult = getCoreParser().parse(source);
  return {
    coreResult,
    program: adaptCoreParseResult(source, coreResult, false),
  };
}

/**
 * Parses an OpenUI Lang source into the compiler's ParsedProgram AST.
 */
export function parseOpenUI(
  source: string,
  options?: { streaming?: boolean; coreResult?: ParseResult }
): ParsedProgram {
  if (options?.coreResult) {
    return adaptCoreParseResult(source, options.coreResult, options.streaming);
  }
  const { coreResult } = parseOpenUIWithCore(source);
  return adaptCoreParseResult(source, coreResult, options?.streaming ?? false);
}

export interface OpenUIStreamSession {
  set(fullText: string, complete?: boolean): OpenUIParseBundle;
  reset(): void;
}

/**
 * Creates a streaming parser session backed by @openuidev/lang-core's
 * createStreamingParser for progressive Studio rendering.
 */
export function createOpenUIStreamParser(): OpenUIStreamSession {
  let parser: StreamParser = createStreamingParser(getLibrarySchema(), "Video");
  return {
    set(fullText: string, complete = false): OpenUIParseBundle {
      const coreResult = parser.set(fullText, complete);
      return {
        coreResult,
        program: adaptCoreParseResult(fullText, coreResult, !complete),
      };
    },
    reset(): void {
      parser = createStreamingParser(getLibrarySchema(), "Video");
    },
  };
}
