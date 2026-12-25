import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

import {
  getDatabaseSchema,
  getPoolSearchPathOptions,
} from '../utils/database-url.util';
import { seedNews } from './seeders/news';
import { seedQuests } from './seeders/quests';
import { seedAchievements } from './seeders/achievements';

// Same fix as PrismaService: PrismaPg ignores `?schema=` in the URL, but
// `prisma db push` created the tables in that schema (e.g. `fishing`).
// search_path is pinned on the pool too, so any raw SQL resolves there.
const schema = getDatabaseSchema(process.env.DATABASE_URL);
const pool = new Pool({
  connectionString: process.env.DATABASE_URL!,
  options: getPoolSearchPathOptions(schema),
});
export const prisma = new PrismaClient({
  adapter: new PrismaPg(pool, { schema }),
});

async function seed() {
  console.log('Seeding news...');
  await seedNews(prisma);

  console.log('Seeding quests...');
  await seedQuests(prisma);

  console.log('Seeding achievements...');
  await seedAchievements(prisma);
}

seed()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
