// Seed do Mercatto: o sistema começa vazio, sem dados de exemplo.
// Este script só confere a conexão com o banco (útil logo depois de
// subir o PostgreSQL e rodar as migrations).

import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const products = await prisma.product.count();
  console.log(`Banco conectado. Produtos cadastrados: ${products}.`);
  console.log('Nenhum dado de exemplo foi criado — o Mercatto começa vazio.');
}

main()
  .catch((error: unknown) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
