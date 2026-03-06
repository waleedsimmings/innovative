import knex, { Knex } from 'knex';
import { config } from '../../config';
import { logger } from '../../shared/logging';

function buildKnexConfig(): Knex.Config {
  const dbConfig: Knex.Config = {
    client: 'pg',
    connection: {
      host: config.db.host,
      port: config.db.port,
      database: config.env === 'test' ? `${config.db.name}_test` : config.db.name,
      user: config.db.user,
      password: config.db.password,
      ...(config.env === 'production' ? { ssl: { rejectUnauthorized: false } } : {}),
    },
    migrations: {
      directory: './src/infrastructure/database/migrations',
      extension: 'ts',
    },
    pool: {
      min: 2,
      max: config.env === 'production' ? 20 : 10,
    },
  };
  return dbConfig;
}

let db: Knex | null = null;

export function getDb(): Knex {
  if (!db) {
    db = knex(buildKnexConfig());
    logger.info(`Database connection initialized for environment: ${config.env}`);
  }
  return db;
}

export function setDb(instance: Knex): void {
  db = instance;
}

export async function closeDb(): Promise<void> {
  if (db) {
    await db.destroy();
    db = null;
    logger.info('Database connection closed');
  }
}
