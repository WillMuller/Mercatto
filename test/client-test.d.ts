// Declaração de tipos do cliente Prisma de teste (SQLite), gerado em
// node_modules/.prisma/client-test a partir de prisma/schema.test.prisma.
// Ele tem a mesma forma do cliente de produção, então cumpre o contrato Db.

declare module '.prisma/client-test' {
  import type { Db } from '../src/db';

  export class PrismaClient implements Db {
    constructor(options?: {
      datasources?: { db?: { url?: string } };
    });
    product: Db['product'];
    sale: Db['sale'];
    expense: Db['expense'];
    $transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
    $disconnect(): Promise<void>;
  }
}
