import { PrismaClient } from '@prisma/client';
import { createApp } from './app';

const PORT = Number(process.env.PORT) || 3000;

const prisma = new PrismaClient();
const app = createApp(prisma);

app.listen(PORT, () => {
  console.log(`Mercatto rodando em http://localhost:${PORT}`);
});
