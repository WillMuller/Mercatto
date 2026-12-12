import type {
  Expense,
  Product,
  Sale,
  SaleItem,
} from './types';

// Contrato mínimo de banco que a API usa. Em produção quem cumpre esse
// contrato é o PrismaClient do PostgreSQL (@prisma/client); nos testes,
// o cliente gerado a partir de prisma/schema.test.prisma (SQLite).
// Como os dois clientes do Prisma têm a mesma forma, a tipagem estrutural
// aceita qualquer um deles sem cast.

export interface ProductDelegate {
  findMany(args?: { orderBy?: { id: 'asc' | 'desc' } }): Promise<Product[]>;
  findUnique(args: { where: { id: number } }): Promise<Product | null>;
  create(args: {
    data: Omit<Product, 'id' | 'createdAt'>;
  }): Promise<Product>;
  update(args: {
    where: { id: number };
    data: Partial<Omit<Product, 'id' | 'createdAt'>>;
  }): Promise<Product>;
  delete(args: { where: { id: number } }): Promise<Product>;
}

// No banco, a forma de pagamento é texto; a API só grava valores válidos
// (validados na entrada), então o registro volta com payment: string.
export type SaleRecord = Omit<Sale, 'payment'> & { payment: string };

export interface SaleDelegate {
  findMany(args?: {
    orderBy?: { id: 'asc' | 'desc' };
    include: { items: { orderBy: { id: 'asc' | 'desc' } } };
  }): Promise<SaleRecord[]>;
  findUnique(args: {
    where: { id: number };
    include: { items: { orderBy: { id: 'asc' | 'desc' } } };
  }): Promise<SaleRecord | null>;
  create(args: {
    data: {
      total: number;
      payment: string;
      items: { create: Omit<SaleItem, 'id' | 'saleId'>[] };
    };
    include: { items: { orderBy: { id: 'asc' | 'desc' } } };
  }): Promise<SaleRecord>;
  update(args: {
    where: { id: number };
    data: { cancelled: boolean };
    include: { items: { orderBy: { id: 'asc' | 'desc' } } };
  }): Promise<SaleRecord>;
}

export interface ExpenseDelegate {
  findMany(args?: { orderBy?: { id: 'asc' | 'desc' } }): Promise<Expense[]>;
  create(args: {
    data: Omit<Expense, 'id' | 'createdAt'>;
  }): Promise<Expense>;
}

export interface Db {
  product: ProductDelegate;
  sale: SaleDelegate;
  expense: ExpenseDelegate;
  $transaction<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
}

// O $transaction do PrismaClient tem sobrecargas (array de operações ou
// função) que não casam estruturalmente com o contrato acima, então o
// cliente passa por este adaptador mínimo antes de entrar na API.
export function adaptDb(client: unknown): Db {
  const c = client as {
    product: ProductDelegate;
    sale: SaleDelegate;
    expense: ExpenseDelegate;
    $transaction: <T>(fn: (tx: unknown) => Promise<T>) => Promise<T>;
  };
  return {
    product: c.product,
    sale: c.sale,
    expense: c.expense,
    $transaction: (fn) => c.$transaction((tx) => fn(tx as Db)),
  };
}
