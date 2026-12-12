// Testes da API do MercadoGest — rodam com o test runner do próprio Node.
// Para rodar: npm test
// Os testes sobem o servidor numa porta de teste, com um arquivo de dados
// temporário, e apagam tudo no final.

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const PORT = 3100;
const BASE = `http://localhost:${PORT}`;
const TEST_DATA = path.join(__dirname, 'data.test.json');

let server;

before(async () => {
  if (fs.existsSync(TEST_DATA)) fs.unlinkSync(TEST_DATA);
  server = spawn('node', ['server.js'], {
    cwd: __dirname,
    env: { ...process.env, PORT: String(PORT), DATA_FILE: TEST_DATA },
  });
  // Espera o servidor subir
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`${BASE}/api/summary`);
      if (res.ok) return;
    } catch {
      // ainda subindo
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  throw new Error('O servidor de teste não subiu.');
});

after(() => {
  server.kill();
  if (fs.existsSync(TEST_DATA)) fs.unlinkSync(TEST_DATA);
});

async function post(route, body) {
  const res = await fetch(`${BASE}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { status: res.status, data: await res.json() };
}

test('cadastra um produto e lista ele', async () => {
  const { status, data } = await post('/api/products', {
    name: 'Arroz 5kg',
    category: 'Alimentos',
    cost: 18,
    price: 25.9,
    stock: 20,
    minStock: 5,
  });
  assert.strictEqual(status, 201);
  assert.strictEqual(data.name, 'Arroz 5kg');
  assert.strictEqual(data.stock, 20);

  const res = await fetch(`${BASE}/api/products`);
  const products = await res.json();
  assert.strictEqual(products.length, 1);
  assert.strictEqual(products[0].name, 'Arroz 5kg');
});

test('rejeita produto sem nome e com preço inválido', async () => {
  const semNome = await post('/api/products', { price: 10, cost: 5, stock: 1 });
  assert.strictEqual(semNome.status, 400);

  const precoInvalido = await post('/api/products', {
    name: 'Feijão',
    price: -1,
    cost: 5,
    stock: 1,
  });
  assert.strictEqual(precoInvalido.status, 400);
});

test('registra uma venda, baixa o estoque e atualiza o resumo', async () => {
  const { data: sale } = await post('/api/sales', {
    items: [{ productId: 1, quantity: 2 }],
    payment: 'pix',
  });
  assert.strictEqual(sale.total, 51.8);
  assert.strictEqual(sale.payment, 'pix');

  const products = await (await fetch(`${BASE}/api/products`)).json();
  assert.strictEqual(products[0].stock, 18);

  const summary = await (await fetch(`${BASE}/api/summary`)).json();
  assert.strictEqual(summary.soldToday, 51.8);
  assert.strictEqual(summary.stockValue, 18 * 18);
});

test('rejeita venda com estoque insuficiente', async () => {
  const { status } = await post('/api/sales', {
    items: [{ productId: 1, quantity: 100 }],
    payment: 'dinheiro',
  });
  assert.strictEqual(status, 400);
});

test('cancela a venda e devolve o estoque', async () => {
  const res = await fetch(`${BASE}/api/sales/1/cancel`, { method: 'POST' });
  assert.strictEqual(res.status, 200);

  const products = await (await fetch(`${BASE}/api/products`)).json();
  assert.strictEqual(products[0].stock, 20);

  const summary = await (await fetch(`${BASE}/api/summary`)).json();
  assert.strictEqual(summary.soldToday, 0);
});

test('lança uma despesa e o saldo do mês cai', async () => {
  const { status } = await post('/api/expenses', {
    description: 'Energia elétrica',
    amount: 150,
  });
  assert.strictEqual(status, 201);

  const summary = await (await fetch(`${BASE}/api/summary`)).json();
  assert.strictEqual(summary.expensesMonth, 150);
  assert.strictEqual(summary.balance, -150);
});

test('produto inexistente retorna 404', async () => {
  const res = await fetch(`${BASE}/api/products/999`);
  assert.strictEqual(res.status, 404);
});

test('o relatório traz os últimos 7 dias e o top de produtos', async () => {
  const report = await (await fetch(`${BASE}/api/report`)).json();
  assert.strictEqual(report.daily.length, 7);
  const today = report.daily[6];
  assert.strictEqual(today.total, 0); // a venda foi cancelada no teste anterior
  assert.ok(Array.isArray(report.topProducts));
});

test('o relatório mensal traz vendas, despesas e lucro do mês', async () => {
  // Registra uma venda no mês atual para o relatório somar
  const { status } = await post('/api/sales', {
    items: [{ productId: 1, quantity: 2 }],
    payment: 'pix',
  });
  assert.strictEqual(status, 201);

  const month = new Date().toISOString().slice(0, 7);
  const report = await (await fetch(`${BASE}/api/report/monthly?month=${month}`)).json();
  assert.strictEqual(report.month, month);
  assert.strictEqual(report.totalSales, 51.8);
  assert.strictEqual(report.totalExpenses, 150); // despesa lançada no teste anterior
  assert.strictEqual(report.profit, 51.8 - 150);
  assert.strictEqual(report.salesCount, 1); // a venda cancelada não conta
  assert.strictEqual(report.topProducts[0].name, 'Arroz 5kg');
  assert.strictEqual(report.topProducts[0].quantity, 2);
  assert.strictEqual(report.topProducts[0].total, 51.8);
  assert.strictEqual(report.byCategory['Alimentos'], 51.8);
  assert.strictEqual(report.byPayment.pix, 51.8);
});

test('o relatório mensal sem mês usa o mês atual e rejeita mês inválido', async () => {
  const month = new Date().toISOString().slice(0, 7);
  const report = await (await fetch(`${BASE}/api/report/monthly`)).json();
  assert.strictEqual(report.month, month);
  assert.strictEqual(report.totalSales, 51.8);

  const invalid = await fetch(`${BASE}/api/report/monthly?month=2026-13`);
  assert.strictEqual(invalid.status, 400);
  const invalidText = await fetch(`${BASE}/api/report/monthly?month=dezembro`);
  assert.strictEqual(invalidText.status, 400);
});

test('o relatório mensal de um mês sem dados traz zeros', async () => {
  const report = await (await fetch(`${BASE}/api/report/monthly?month=2000-01`)).json();
  assert.strictEqual(report.month, '2000-01');
  assert.strictEqual(report.totalSales, 0);
  assert.strictEqual(report.totalExpenses, 0);
  assert.strictEqual(report.profit, 0);
  assert.strictEqual(report.salesCount, 0);
  assert.deepStrictEqual(report.topProducts, []);
});

test('alerta de estoque mínimo monta a lista de compras sugerida', async () => {
  // Café abaixo do mínimo e Açúcar zerado entram; Leite abastecido fica fora.
  await post('/api/products', { name: 'Café 500g', category: 'Alimentos', cost: 10, price: 16, stock: 2, minStock: 10 });
  await post('/api/products', { name: 'Açúcar 1kg', category: 'Alimentos', cost: 5, price: 8, stock: 0, minStock: 4 });
  await post('/api/products', { name: 'Leite 1L', category: 'Laticínios', cost: 4, price: 6.5, stock: 50, minStock: 5 });

  const list = await (await fetch(`${BASE}/api/shopping-list`)).json();
  assert.strictEqual(list.count, 2);
  // Mais urgente primeiro: o zerado, depois o abaixo do mínimo.
  assert.strictEqual(list.items[0].name, 'Açúcar 1kg');
  assert.strictEqual(list.items[0].suggestedQuantity, 8); // repõe até o dobro do mínimo (4 x 2 - 0)
  assert.strictEqual(list.items[0].estimatedCost, 40);
  assert.strictEqual(list.items[1].name, 'Café 500g');
  assert.strictEqual(list.items[1].suggestedQuantity, 18); // 10 x 2 - 2
  assert.strictEqual(list.items[1].estimatedCost, 180);
  assert.strictEqual(list.totalEstimatedCost, 220);

  const summary = await (await fetch(`${BASE}/api/summary`)).json();
  assert.strictEqual(summary.lowStockCount, 2);
});

test('rejeita estoque mínimo negativo', async () => {
  const { status } = await post('/api/products', {
    name: 'Sal',
    price: 3,
    cost: 1.5,
    stock: 10,
    minStock: -1,
  });
  assert.strictEqual(status, 400);
});

test('produto reposto sai da lista de compras', async () => {
  const products = await (await fetch(`${BASE}/api/products`)).json();
  const cafe = products.find((p) => p.name === 'Café 500g');
  const res = await fetch(`${BASE}/api/products/${cafe.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: cafe.name, category: cafe.category, cost: cafe.cost, price: cafe.price, stock: 30, minStock: 10 }),
  });
  assert.strictEqual(res.status, 200);

  const list = await (await fetch(`${BASE}/api/shopping-list`)).json();
  assert.strictEqual(list.count, 1);
  assert.strictEqual(list.items[0].name, 'Açúcar 1kg');
});
