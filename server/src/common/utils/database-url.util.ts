/**
 * The `?schema=` parameter of DATABASE_URL (e.g. `?schema=fishing`).
 *
 * `prisma db push` honours it and creates the tables in that schema, but
 * the `@prisma/adapter-pg` runtime adapter ignores the URL parameter and
 * defaults to `public` — so the schema has to be parsed out of the URL
 * and handed to `PrismaPg` explicitly, otherwise every runtime query
 * looks for the tables in the wrong schema.
 */
export function getDatabaseSchema(
  connectionString: string | undefined | null,
): string {
  if (!connectionString) return 'public';

  try {
    return new URL(connectionString).searchParams.get('schema') || 'public';
  } catch {
    return 'public';
  }
}

/** Quoted PostgreSQL identifier for a schema name (embedded quotes doubled). */
export function quoteSchemaIdentifier(schema: string): string {
  return `"${schema.replaceAll('"', '""')}"`;
}

/**
 * `search_path` value that resolves unqualified table names (raw SQL such
 * as `$executeRaw`/`$queryRaw`, which Prisma passes through verbatim)
 * against the DATABASE_URL schema first, falling back to `public`.
 */
export function buildSearchPath(schema: string): string {
  return schema === 'public'
    ? 'public'
    : `${quoteSchemaIdentifier(schema)},public`;
}

/**
 * libpq startup options setting `search_path` before the first query runs.
 * Applied by the server during connection setup, so there is no race with
 * the first checkout of a fresh client (a `pool.on('connect')` SET would
 * compete with the adapter's first query on the same client).
 */
export function getPoolSearchPathOptions(schema: string): string {
  return `-c search_path=${buildSearchPath(schema)}`;
}
