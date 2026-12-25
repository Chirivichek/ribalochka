import z from 'zod';

/**
 * Minimal local-launch contract: only DATABASE_URL and JWT_SECRET are
 * required. Everything else is optional (with localhost-friendly defaults
 * where the code expects a value). Cloud credentials for mail, Google
 * OAuth and Upstash Redis were removed together with those integrations;
 * unknown variables left in an old .env are simply ignored by zod.
 */
export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'production', 'test'], {
      message: 'NODE_ENV must be development, production, or test',
    })
    .default('development'),

  PORT: z.string().default('5000'),
  CLIENT_URL: z
    .url('CLIENT_URL must be a valid URL')
    .default('http://localhost:5173'),
  API_URL: z
    .url('API_URL must be a valid URL')
    .default('http://localhost:5000'),
  // Empty (or the old `.example.com` placeholder from .env.example) means
  // "no domain attribute": correct for localhost, cookies stay host-only.
  COOKIE_DOMAIN: z
    .string()
    .trim()
    .optional()
    .transform((value) =>
      value && value !== '.example.com' ? value : undefined,
    ),

  DATABASE_URL: z.url('DATABASE_URL must be a valid URL').min(1),
  // Optional: PrismaService falls back to DATABASE_URL when unset.
  POOLER_DATABASE_URL: z
    .url('POOLER_DATABASE_URL must be a valid URL')
    .optional(),

  // Optional Supabase Storage for avatars; the server runs without it.
  SUPABASE_URL: z.url('SUPABASE_URL must be a valid URL').optional(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),

  JWT_SECRET: z.string().min(1, 'JWT_SECRET is required'),
  JWT_ACCESS_TOKEN_EXPIRATION: z.string().default('15m'),
  JWT_REFRESH_TOKEN_EXPIRATION: z.string().default('7d'),

  // Only the reset-token TTL is still read; the secret is kept optional
  // for backwards compatibility with existing .env files.
  JWT_RESET_SECRET: z.string().optional(),
  JWT_RESET_TOKEN_EXPIRATION: z.string().default('15m'),
});
