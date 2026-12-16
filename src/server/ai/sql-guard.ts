import { parse, toSql, type Statement } from "pgsql-ast-parser";

export class SqlRejected extends Error { override name = "SqlRejected"; }
const reject = (why: string): never => { throw new SqlRejected(`Query refused: ${why}.`); };

/** Syntax the guard understands. Anything else, including parser features added later, is refused. */
const NODES = new Set(["select", "with", "statement", "table", "ref", "call", "cast", "integer", "numeric", "string", "boolean", "null", "binary", "unary", "ternary", "case", "extract", "list",
  "INNER JOIN", "LEFT JOIN"]);
const FUNCTIONS = new Set(["count", "sum", "avg", "min", "max", "round", "abs", "coalesce", "nullif", "greatest", "least", "lower", "upper", "date_trunc", "to_char"]);
const CASTS = new Set(["text", "varchar", "int", "integer", "bigint", "numeric", "decimal", "float", "float8", "double precision", "date", "boolean"]);
const MAX_LENGTH = 2000, MAX_TABLES = 4, MAX_NODES = 400;
export const ROW_LIMIT = 50;

type Node = Record<string, unknown>;
const isNode = (v: unknown): v is Node => !!v && typeof v === "object" && !Array.isArray(v);
const joinsOnColumns = (on: unknown): boolean => {
  if (!isNode(on)) return false;
  if (on.type === "binary" && on.op === "=") return isNode(on.left) && isNode(on.right) && on.left.type === "ref" && on.right.type === "ref" && JSON.stringify(on.left) !== JSON.stringify(on.right);
  return on.type === "binary" && on.op === "AND" && (joinsOnColumns(on.left) || joinsOnColumns(on.right));
};

/**
 * Accepts one SELECT over `views` and returns the SQL to run. The output is rebuilt from the parsed
 * tree, so what runs is exactly what was checked, and it always carries a row limit.
 */
export function guardSql(input: string, views: ReadonlySet<string>): string {
  if (input.length > MAX_LENGTH) reject("it is too long");
  let statements: Statement[] = [];
  try { statements = parse(input); } catch { reject("it could not be read"); }
  if (statements.length !== 1) reject("only one statement is allowed");
  const root = statements[0]!;
  if (root.type !== "select" && root.type !== "with") reject("only SELECT is allowed");
  let tables = 0, nodes = 0;
  const walk = (value: unknown, parent: string): void => {
    if (Array.isArray(value)) { value.forEach((v) => walk(v, parent)); return; }
    if (!isNode(value)) return;
    if (++nodes > MAX_NODES) reject("it is too complex");
    const type = typeof value.type === "string" ? value.type : null;
    if (type && parent !== "cast.to" && !NODES.has(type)) reject(`${type} is not allowed`);
    if (value.for || value.skip) reject("locking is not allowed");
    if (type === "with") {
      if (value !== (root as unknown)) reject("WITH is only allowed at the start");
      for (const b of value.bind as { alias: { name: string }; statement: { type: string } }[]) {
        // A distinct prefix means a WITH name can never hide or stand in for a real table.
        if (!/^t_[a-z0-9_]+$/.test(b.alias.name)) reject("WITH names must start with t_");
        if (b.statement.type !== "select") reject("only SELECT is allowed inside WITH");
      }
    }
    if (type === "table") {
      const { name, schema } = value.name as { name: string; schema?: string };
      if (schema || !(views.has(name) || (root.type === "with" && root.bind.some((b) => b.alias.name === name)))) reject(`${schema ? `${schema}.` : ""}${name} is not available`);
      if (++tables > MAX_TABLES) reject("it reads too many tables");
    }
    if (type === "call") {
      const fn = value.function as { name: string; schema?: string };
      if (fn.schema || !FUNCTIONS.has(fn.name.toLowerCase())) reject(`function ${fn.name} is not allowed`);
    }
    if (type === "cast" && !CASTS.has(String((value.to as Node).name).toLowerCase())) reject("that conversion is not allowed");
    if (type === "select") {
      // Unrestricted joins could multiply rows without end, so each must match columns.
      ((value.from as Node[] | undefined) ?? []).forEach((f, i) => { if (i > 0 && !(isNode(f.join) && joinsOnColumns(f.join.on))) reject("each join needs a matching column"); });
    }
    for (const [k, v] of Object.entries(value)) if (k !== "to" || type !== "cast") walk(v, k);
  };
  walk(root, "");
  if (!tables) reject("it does not read any data");
  return `select * from (${toSql.statement(root)}) as result limit ${ROW_LIMIT}`;
}
