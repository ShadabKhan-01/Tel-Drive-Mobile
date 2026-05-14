// drizzle.config.ts
import type { Config } from 'drizzle-kit';

export default {
  schema: './db/schema.ts',
  out: './drizzle', // Migrations will be generated here
  dialect: 'sqlite',
  driver: 'expo', // Specifically optimized for expo-sqlite
} satisfies Config;