import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function run() {
  try {
    const users = await prisma.user.findMany({
      select: {
        id: true,
        email: true,
        role: true,
        firstName: true,
        lastName: true
      }
    });
    console.log('--- DATABASE DIAGNOSTIC RESULTS ---');
    console.log('Users count in database:', users.length);
    console.log('Seeded Users list:', JSON.stringify(users, null, 2));
  } catch (error) {
    console.error('Error querying SQLite database:', error);
  } finally {
    await prisma.$disconnect();
  }
}

run();
