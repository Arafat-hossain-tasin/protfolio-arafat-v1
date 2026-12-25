import { AsyncLocalStorage } from 'node:async_hooks';
import pg from 'pg';
import path from 'node:path';
import fs from 'node:fs';

export async function openStorage(connectionString, dataDir, uploadDir) {
  if (connectionString) {
    const url = new URL(connectionString);
    if (!['postgres:', 'postgresql:'].includes(url.protocol)) throw new Error('Invalid DATABASE_URL');
    // pg connection-string SSL options could override certificate verification.
    for (const key of [...url.searchParams.keys()]) if (/^ssl/i.test(key)) url.searchParams.delete(key);
    const pool = new pg.Pool({
      connectionString: url.href,
      ssl: { rejectUnauthorized: true },
      max: 4,
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: 30000,
    });
    pool.on('error', () => console.error('Lost idle PostgreSQL connection.'));
    const active = new AsyncLocalStorage();
    const query = (sql, args) => {
      let index = 0;
      return (active.getStore() || pool).query(
        sql.replace(/\?/g, () => '$' + ++index),
        args,
      );
    };
    return {
      postgres: true,
      prepare(sql) {
        return {
          get: (...args) => this.get(sql, ...args),
          all: (...args) => this.all(sql, ...args),
          run: (...args) => this.run(sql, ...args),
        };
      },
      exec: (sql) => query(sql, []),
      async run(sql, ...args) {
        return { changes: (await query(sql, args)).rowCount };
      },
      async all(sql, ...args) {
        return (await query(sql, args)).rows;
      },
      async get(sql, ...args) {
        return (await query(sql, args)).rows[0];
      },
      async file(id) {
        return (await this.get('SELECT bytes FROM uploads WHERE id=?', id))?.bytes;
      },
      async transaction(fn) {
        const client = await pool.connect();
        try {
          await client.query('BEGIN');
          // Serialize changes to the owner's state, including related workflow effects.
          await client.query('SELECT id FROM site_state WHERE id=1 FOR UPDATE');
          const result = await active.run(client, () => fn(client));
          await client.query('COMMIT');
          return result;
        } catch (error) {
          await client.query('ROLLBACK');
          throw error;
        } finally {
          client.release();
        }
      },
      close: () => pool.end(),
    };
  }
  if (process.env.RENDER === 'true' || process.env.RENDER_SERVICE_ID) {
    throw new Error('Set DATABASE_URL on Render. Temporary disk storage is disabled.');
  }
  const { DatabaseSync } = await import('node:sqlite');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.mkdirSync(uploadDir, { recursive: true });
  const sqlite = new DatabaseSync(path.join(dataDir, 'portfolio.sqlite'));
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  let pending = Promise.resolve();
  return {
    postgres: false,
    prepare: (sql) => sqlite.prepare(sql),
    exec: (sql) => sqlite.exec(sql),
    transaction(fn) {
      const work = pending.then(async () => {
        sqlite.exec('BEGIN IMMEDIATE');
        try {
          const result = await fn(sqlite);
          sqlite.exec('COMMIT');
          return result;
        } catch (e) {
          sqlite.exec('ROLLBACK');
          throw e;
        }
      });
      pending = work.catch(() => {});
      return work;
    },
    run: (sql, ...args) => sqlite.prepare(sql).run(...args),
    all: (sql, ...args) => sqlite.prepare(sql).all(...args),
    get: (sql, ...args) => sqlite.prepare(sql).get(...args),
    close: () => sqlite.close(),
  };
}
