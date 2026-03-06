import dotenv from 'dotenv';

dotenv.config();

function requireEnv(key: string, defaultValue?: string): string {
  const value = process.env[key] || defaultValue;
  if (!value) {
    throw new Error(`Missing required environment variable: ${key}`);
  }
  return value;
}

export const config = {
  env: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 3000,

  db: {
    host: requireEnv('DB_HOST', 'localhost'),
    port: Number(process.env.DB_PORT) || 5432,
    name: requireEnv('DB_NAME', 'innovative'),
    user: requireEnv('DB_USER', 'postgres'),
    password: requireEnv('DB_PASSWORD', 'postgres'),
  },

  auth: {
    domain: requireEnv('AUTH0_DOMAIN', 'your-tenant.auth0.com'),
    audience: requireEnv('AUTH0_AUDIENCE', 'https://api.innovative.com'),
    clientId: requireEnv('AUTH0_CLIENT_ID', 'your-client-id'),
    get issuer(): string {
      return `https://${config.auth.domain}/`;
    },
    get jwksUri(): string {
      return `https://${config.auth.domain}/.well-known/jwks.json`;
    },
  },

  security: {
    requestSigningSecret: requireEnv('REQUEST_SIGNING_SECRET', 'dev-signing-secret-change-me'),
    signatureTimestampToleranceMs: 300_000, // 5 minutes
  },

  cors: {
    origin: process.env.CORS_ORIGIN || 'http://localhost:3001',
  },

  rateLimit: {
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MS) || 900_000,
    maxRequests: Number(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  },

  logging: {
    level: process.env.LOG_LEVEL || 'info',
  },
} as const;
