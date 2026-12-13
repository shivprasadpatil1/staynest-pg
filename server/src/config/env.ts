import dotenv from 'dotenv';

dotenv.config();

export const env = {
  port: Number(process.env.PORT ?? 5000),
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/staynest',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-me',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-change-me',
  // Comma-separated list, e.g. https://staynest.vercel.app,http://localhost:5173
  clientUrls: (process.env.CLIENT_URL ?? 'http://localhost:5173')
    .split(',')
    .map((url) => url.trim().replace(/\/$/, ''))
    .filter(Boolean),
  isProduction: process.env.NODE_ENV === 'production',
  smtpHost: process.env.SMTP_HOST,
  smtpPort: Number(process.env.SMTP_PORT ?? 587),
  smtpUser: process.env.SMTP_USER,
  smtpPass: process.env.SMTP_PASS,
  mailFrom: process.env.MAIL_FROM ?? 'StayNest <no-reply@staynest.local>',
};

// Production me default secret ke saath server start hi nahi hoga.
if (env.isProduction) {
  const weak = [
    env.jwtAccessSecret.includes('change-me'),
    env.jwtRefreshSecret.includes('change-me'),
    !process.env.MONGODB_URI,
  ];
  if (weak.some(Boolean)) {
    throw new Error(
      'Production env missing: MONGODB_URI, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET set karo',
    );
  }
}
