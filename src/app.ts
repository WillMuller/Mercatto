import express from 'express';
import type { NextFunction, Request, Response } from 'express';
import path from 'path';
import type { Db, SaleRecord } from './db';
import { buildShoppingList } from './shopping-list';
import type { ExpenseInput, Product, ProductInput, SaleInput } from './types';
import {
  isPaymentMethod,
  productData,
  validateExpense,
  validateProduct,
} from './validation';

// Mercatto — API REST em Node.js + Express + TypeScript
// Produtos, vendas, estoque e caixa de um mercado pequeno.
// Os dados ficam no PostgreSQL, via Prisma (prisma/schema.prisma).

type Handler = (req: Request, res: Response) => Promise<void>;

// O Express 4 não captura erros de handlers async; este embrulho passa
// qualquer falha para o middleware de erro no fim do arquivo.
function route(handler: Handler) {
  return (req: Request, res: Response, next: NextFunction): void => {
    handler(req, res).catch(next);
  };
}

const INCLUDE_ITEMS = { items: { orderBy: { id: 'asc' as const } } };

export function createApp(db: Db): express.Express {
  const app = express();

  app.use(express.json());
  app.use(express.static(path.join(__dirname, '..', 'public')));

  // GET /api/health — verificação rápida de que a API está no ar
  // (para monitoramento e Docker). Não consulta o banco nem expõe dados.
  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'mercatto' });
  });

  // ---------- Produtos ----------

  // GET /api/products — lista todos os produtos
  app.get(
    '/api/products',
    route(async (_req, res) => {
      const products = await db.product.findMany({ orderBy: { id: 'asc' } });
      res.json(products);
    })
  );

  // GET /api/products/:id — busca um produto
  app.get(
    '/api/products/:id',
    route(async (req, res) => {
      const product = await db.product.findUnique({
        where: { id: Number(req.params.id) },
      });
      if (!product) {
        res.status(404).json({ error: 'Produto não encontrado.' });
        return;
      }
      res.json(product);
    })
  );

  // POST /api/products — cadastra um produto
  app.post(
    '/api/products',
    route(async (req, res) => {
      const error = validateProduct(req.body);
      if (error) {
        res.status(400).json({ error });
        return;
      }
      const product = await db.product.create({
        data: productData(req.body as ProductInput),
      });
      res.status(201).json(product);
    })
  );

  // PUT /api/products/:id — atualiza um produto
  app.put(
    '/api/products/:id',
    route(async (req, res) => {
      const error = validateProduct(req.body);
      if (error) {
        res.status(400).json({ error });
        return;
      }
      const id = Number(req.params.id);
      const existing = await db.product.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Produto não encontrado.' });
        return;
      }
      const product = await db.product.update({
        where: { id },
        data: productData(req.body as ProductInput),
      });
      res.json(product);
    })
  );

  // DELETE /api/products/:id — remove um produto
  app.delete(
    '/api/products/:id',
    route(async (req, res) => {
      const id = Number(req.params.id);
      const existing = await db.product.findUnique({ where: { id } });
      if (!existing) {
        res.status(404).json({ error: 'Produto não encontrado.' });
        return;
      }
      await db.product.delete({ where: { id } });
      res.status(204).send();
    })
  );

  // ---------- Alerta de estoque mínimo e lista de compras ----------

  // GET /api/shopping-list — alerta de estoque mínimo + lista de compras sugerida
  app.get(
    '/api/shopping-list',
    route(async (_req, res) => {
      const products = await db.product.findMany({ orderBy: { id: 'asc' } });
      res.json(buildShoppingList(products));
    })
  );

  // ---------- Vendas ----------

  // GET /api/sales — lista as vendas (com itens)
  app.get(
    '/api/sales',
    route(async (_req, res) => {
      const sales = await db.sale.findMany({
        orderBy: { id: 'asc' },
        include: INCLUDE_ITEMS,
      });
      res.json(sales);
    })
  );

  // POST /api/sales — registra uma venda e baixa o estoque
  // body: { items: [{ productId, quantity }], payment: "dinheiro" | "pix" | "cartao" | "fiado" }
  app.post(
    '/api/sales',
    route(async (req, res) => {
      const body = (req.body ?? {}) as Partial<SaleInput>;
      const { items, payment } = body;
      if (!Array.isArray(items) || items.length === 0) {
        res.status(400).json({ error: 'A venda precisa de pelo menos um item.' });
        return;
      }
      if (!isPaymentMethod(payment)) {
        res.status(400).json({ error: 'Forma de pagamento inválida.' });
        return;
      }

      // Valida todos os itens antes de baixar qualquer estoque. Se o mesmo
      // produto aparecer duas vezes, as quantidades somam na conferência.
      const productsById = new Map<number, Product>();
      const reserved = new Map<number, number>();
      const saleItems: {
        productId: number;
        name: string;
        price: number;
        quantity: number;
        subtotal: number;
      }[] = [];

      for (const item of items) {
        const productId = Number(item?.productId);
        let product = productsById.get(productId);
        if (!product) {
          product =
            (await db.product.findUnique({ where: { id: productId } })) ??
            undefined;
          if (!product) {
            res
              .status(400)
              .json({ error: `Produto ${item?.productId} não encontrado.` });
            return;
          }
          productsById.set(productId, product);
        }
        if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
          res.status(400).json({
            error: 'A quantidade precisa ser um número inteiro maior que zero.',
          });
          return;
        }
        const totalReserved = (reserved.get(productId) ?? 0) + item.quantity;
        if (product.stock < totalReserved) {
          res
            .status(400)
            .json({ error: `Estoque insuficiente para ${product.name}.` });
          return;
        }
        reserved.set(productId, totalReserved);
        saleItems.push({
          productId: product.id,
          name: product.name,
          price: product.price,
          quantity: item.quantity,
          subtotal: product.price * item.quantity,
        });
      }

      const total = saleItems.reduce((sum, item) => sum + item.subtotal, 0);

      // Grava a venda e baixa o estoque numa transação só: ou acontece
      // tudo, ou não acontece nada.
      const sale = await db.$transaction(async (tx) => {
        for (const [productId, quantity] of reserved) {
          const product = productsById.get(productId) as Product;
          await tx.product.update({
            where: { id: productId },
            data: { stock: product.stock - quantity },
          });
        }
        return tx.sale.create({
          data: { total, payment, items: { create: saleItems } },
          include: INCLUDE_ITEMS,
        });
      });

      res.status(201).json(sale);
    })
  );

  // POST /api/sales/:id/cancel — cancela uma venda e devolve o estoque
  app.post(
    '/api/sales/:id/cancel',
    route(async (req, res) => {
      const id = Number(req.params.id);
      const sale = await db.sale.findUnique({
        where: { id },
        include: INCLUDE_ITEMS,
      });
      if (!sale) {
        res.status(404).json({ error: 'Venda não encontrada.' });
        return;
      }
      if (sale.cancelled) {
        res.status(400).json({ error: 'Essa venda já foi cancelada.' });
        return;
      }

      const cancelled = await db.$transaction(async (tx) => {
        for (const item of sale.items) {
          const product = await tx.product.findUnique({
            where: { id: item.productId },
          });
          if (product) {
            await tx.product.update({
              where: { id: product.id },
              data: { stock: product.stock + item.quantity },
            });
          }
        }
        return tx.sale.update({
          where: { id },
          data: { cancelled: true },
          include: INCLUDE_ITEMS,
        });
      });

      res.json(cancelled);
    })
  );

  // ---------- Despesas (Caixa) ----------

  // GET /api/expenses — lista as despesas
  app.get(
    '/api/expenses',
    route(async (_req, res) => {
      const expenses = await db.expense.findMany({ orderBy: { id: 'asc' } });
      res.json(expenses);
    })
  );

  // POST /api/expenses — lança uma despesa
  app.post(
    '/api/expenses',
    route(async (req, res) => {
      const error = validateExpense(req.body);
      if (error) {
        res.status(400).json({ error });
        return;
      }
      const body = req.body as ExpenseInput;
      const expense = await db.expense.create({
        data: { description: body.description.trim(), amount: body.amount },
      });
      res.status(201).json(expense);
    })
  );

  // ---------- Relatório ----------

  // GET /api/report — últimos 7 dias, vendas por categoria e por pagamento, top produtos
  app.get(
    '/api/report',
    route(async (_req, res) => {
      const [sales, products] = await Promise.all([
        db.sale.findMany({ orderBy: { id: 'asc' }, include: INCLUDE_ITEMS }),
        db.product.findMany({ orderBy: { id: 'asc' } }),
      ]);
      const activeSales = sales.filter((s) => !s.cancelled);

      // Últimos 7 dias (incluindo hoje)
      const days: string[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        days.push(d.toISOString().slice(0, 10));
      }
      const daily = days.map((day) => ({
        day,
        label: new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', {
          weekday: 'short',
          day: '2-digit',
        }),
        total: activeSales
          .filter((s) => s.createdAt.toISOString().slice(0, 10) === day)
          .reduce((sum, s) => sum + s.total, 0),
      }));

      const { byCategory, topProducts, byPayment } = aggregateSales(
        activeSales,
        products,
        false
      );

      res.json({ daily, byCategory, topProducts, byPayment });
    })
  );

  // GET /api/report/monthly?month=YYYY-MM — relatório do mês:
  // total de vendas, total de despesas, lucro, produtos mais vendidos,
  // vendas por categoria e por forma de pagamento.
  // Sem o parâmetro month, usa o mês atual. Vendas canceladas não contam.
  app.get(
    '/api/report/monthly',
    route(async (req, res) => {
      const month =
        typeof req.query.month === 'string' && req.query.month
          ? req.query.month
          : new Date().toISOString().slice(0, 7);
      if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
        res.status(400).json({ error: 'O mês precisa estar no formato AAAA-MM.' });
        return;
      }

      const [sales, expenses, products] = await Promise.all([
        db.sale.findMany({ orderBy: { id: 'asc' }, include: INCLUDE_ITEMS }),
        db.expense.findMany({ orderBy: { id: 'asc' } }),
        db.product.findMany({ orderBy: { id: 'asc' } }),
      ]);

      const monthSales = sales.filter(
        (s) => !s.cancelled && s.createdAt.toISOString().slice(0, 7) === month
      );
      const totalSales = monthSales.reduce((sum, s) => sum + s.total, 0);
      const totalExpenses = expenses
        .filter((e) => e.createdAt.toISOString().slice(0, 7) === month)
        .reduce((sum, e) => sum + e.amount, 0);

      const { byCategory, topProducts, byPayment } = aggregateSales(
        monthSales,
        products,
        true
      );

      res.json({
        month,
        totalSales,
        totalExpenses,
        profit: totalSales - totalExpenses,
        salesCount: monthSales.length,
        topProducts,
        byCategory,
        byPayment,
      });
    })
  );

  // ---------- Resumo ----------

  // GET /api/summary — vendido hoje, vendas do mês, despesas do mês, saldo e valor em estoque
  app.get(
    '/api/summary',
    route(async (_req, res) => {
      const [sales, expenses, products] = await Promise.all([
        db.sale.findMany({ orderBy: { id: 'asc' }, include: INCLUDE_ITEMS }),
        db.expense.findMany({ orderBy: { id: 'asc' } }),
        db.product.findMany({ orderBy: { id: 'asc' } }),
      ]);
      const today = new Date().toISOString().slice(0, 10);
      const month = today.slice(0, 7);

      const activeSales = sales.filter((s) => !s.cancelled);
      const soldToday = activeSales
        .filter((s) => s.createdAt.toISOString().slice(0, 10) === today)
        .reduce((sum, s) => sum + s.total, 0);
      const soldMonth = activeSales
        .filter((s) => s.createdAt.toISOString().slice(0, 7) === month)
        .reduce((sum, s) => sum + s.total, 0);
      const expensesMonth = expenses
        .filter((e) => e.createdAt.toISOString().slice(0, 7) === month)
        .reduce((sum, e) => sum + e.amount, 0);
      const stockValue = products.reduce((sum, p) => sum + p.cost * p.stock, 0);
      const lowStock = products.filter((p) => p.stock <= p.minStock);

      res.json({
        soldToday,
        soldMonth,
        expensesMonth,
        balance: soldMonth - expensesMonth,
        stockValue,
        lowStock,
        lowStockCount: lowStock.length,
        productsCount: products.length,
        salesCount: activeSales.length,
      });
    })
  );

  // Erro inesperado (ex.: banco fora do ar) vira 500 em JSON.
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Erro interno do servidor.' });
  });

  return app;
}

// Soma vendas por categoria, por forma de pagamento e monta o top 5 de
// produtos. No relatório mensal o top traz também o valor vendido.
function aggregateSales(
  sales: SaleRecord[],
  products: Product[],
  withTotals: boolean
): {
  byCategory: Record<string, number>;
  byPayment: Record<string, number>;
  topProducts: { name: string; quantity: number; total?: number }[];
} {
  const byCategory: Record<string, number> = {};
  const byPayment: Record<string, number> = {};
  const byProduct = new Map<string, { name: string; quantity: number; total: number }>();

  for (const sale of sales) {
    byPayment[sale.payment] = (byPayment[sale.payment] ?? 0) + sale.total;
    for (const item of sale.items) {
      const product = products.find((p) => p.id === item.productId);
      const category = product ? product.category : 'Geral';
      byCategory[category] = (byCategory[category] ?? 0) + item.subtotal;
      const entry = byProduct.get(item.name) ?? {
        name: item.name,
        quantity: 0,
        total: 0,
      };
      entry.quantity += item.quantity;
      entry.total += item.subtotal;
      byProduct.set(item.name, entry);
    }
  }

  const topProducts = [...byProduct.values()]
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5)
    .map((entry) =>
      withTotals
        ? entry
        : { name: entry.name, quantity: entry.quantity }
    );

  return { byCategory, byPayment, topProducts };
}
