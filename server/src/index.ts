import app from './app';
import { connectDB } from './config/db';
import { env } from './config/env';
import { startReminderJob } from './services/reminders';
import { seedDemoData } from './services/demoSeed';

async function start(): Promise<void> {
  await connectDB();
  if (process.env.DEMO_SEED === 'true') {
    await seedDemoData();
  }
  startReminderJob();
  app.listen(env.port, () => {
    console.log(`StayNest API running on http://localhost:${env.port}`);
  });
}

start().catch((error) => {
  console.error('Failed to start server', error);
  process.exit(1);
});
