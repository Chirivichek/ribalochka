import { Injectable, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';

import {
  getDatabaseSchema,
  getPoolSearchPathOptions,
} from '../utils/database-url.util';

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private pool: Pool;

  constructor(configService: ConfigService) {
    // Local setups only set DATABASE_URL; the pooler URL is for hosted setups.
    const databaseUrl = configService.get<string>('DATABASE_URL');
    const connectionString =
      configService.get<string>('POOLER_DATABASE_URL') ?? databaseUrl;
    // PrismaPg ignores `?schema=` in the URL (defaults to `public`), while
    // `prisma db push` created the tables in the DATABASE_URL schema — pass
    // it explicitly so runtime queries hit the same schema.
    const schema = getDatabaseSchema(databaseUrl ?? connectionString);
    const pool = new Pool({
      connectionString,
      // Raw SQL ($executeRaw/$queryRaw) is passed through verbatim and
      // looks tables up via search_path, which defaults to `public` —
      // pin it to the DATABASE_URL schema via startup options so
      // `SELECT ... FROM player_profiles` resolves there.
      options: getPoolSearchPathOptions(schema),
      max: 20,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 2000,
    });
    const adapter = new PrismaPg(pool, { schema });

    super({ adapter });
    this.pool = pool;
  }

  async onModuleInit() {
    await this.$connect();
  }

  async onModuleDestroy() {
    await this.$disconnect();
    await this.pool.end();
  }
}
