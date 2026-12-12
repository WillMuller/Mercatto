import { PrismaClient } from '@prisma/client';
import { createApp } from './app';
import { adaptDb } from './db';

const PORT = Number(process.env.PORT) || 3000;

const prisma = new PrismaClient();
const app = createApp(adaptDb(prisma));

app.listen(PORT, () => {
  console.log(`Mercatto rodando em http://localhost:${PORT}`);
});
