import mongoose from 'mongoose';
import { env } from '../src/config/env';
import { seedDemoData } from '../src/services/demoSeed';

async function main() {
  await mongoose.connect(env.mongoUri);
  await seedDemoData();
  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
