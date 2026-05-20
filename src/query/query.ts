import { search as jmesSearch } from '@jmespath-community/jmespath';
import { JSONPath } from 'jsonpath-plus';

import { parseJson } from '../json/parse';
import { MAX_QUERY_LENGTH, MAX_QUERY_RESULTS } from '../limits';
import { type Result, err, ok } from '../types/result';

/** Selects the query dialect passed to `runQuery`. */
export type QueryLanguage = 'jsonpath' | 'jmespath';

/** Result of a `runQuery` call. */
export type QueryResult = {
  matches: unknown[];
};

/** Error returned by `runQuery` when the data or the query itself is invalid. */
export type QueryInputError = {
  kind: 'data' | 'query';
  message: string;
};

/**
 * Run a JSONPath or JMESPath query against a JSON document.
 *
 * @param dataText - JSON document to query.
 * @param query - Query expression in the selected dialect.
 * @param language - Either `'jsonpath'` or `'jmespath'`.
 * @returns A Result whose ok value lists the matches (truncated to the documented cap), or a QueryInputError when the data is invalid JSON or the query is empty, over the length cap, or syntactically wrong.
 * @example
 * const r = runQuery('{"a":[1,2,3]}', '$.a[*]', 'jsonpath');
 * if (r.ok) {
 *   console.log(r.value.matches);
 * }
 */
export function runQuery(
  dataText: string,
  query: string,
  language: QueryLanguage,
): Result<QueryResult, QueryInputError> {
  const data = parseJson(dataText);
  if (!data.ok) {
    return err({ kind: 'data', message: data.error.message });
  }
  if (query.trim().length === 0) {
    return err({ kind: 'query', message: 'Query is empty.' });
  }
  if (query.length > MAX_QUERY_LENGTH) {
    return err({
      kind: 'query',
      message: `Query exceeds the ${String(MAX_QUERY_LENGTH)}-character limit.`,
    });
  }
  if (language === 'jsonpath') {
    return runJsonPath(data.value, query);
  }
  return runJmesPath(data.value, query);
}

function runJsonPath(value: unknown, query: string): Result<QueryResult, QueryInputError> {
  try {
    const json = value as object;
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-explicit-any -- jsonpath-plus returns `any`; we narrow to unknown[]
    const result: any = JSONPath({ path: query, json, wrap: true });
    const matches: unknown[] = Array.isArray(result) ? result : [];
    if (matches.length > MAX_QUERY_RESULTS) {
      // Truncate but keep the result kind ok — UI can show "showing first N".
      return ok({ matches: matches.slice(0, MAX_QUERY_RESULTS) });
    }
    return ok({ matches });
  } catch (e) {
    return err({ kind: 'query', message: messageOf(e) });
  }
}

function runJmesPath(value: unknown, query: string): Result<QueryResult, QueryInputError> {
  try {
    const data = value as Parameters<typeof jmesSearch>[0];
    const matched: unknown = jmesSearch(data, query);
    return ok({ matches: matched === null ? [] : [matched] });
  } catch (e) {
    return err({ kind: 'query', message: messageOf(e) });
  }
}

function messageOf(e: unknown): string {
  if (e instanceof Error) {
    return e.message;
  }
  return 'Query failed';
}
