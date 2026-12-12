// MercadoGest — API REST em Node.js + Express
// Produtos, vendas, estoque e caixa de um mercado pequeno.
// Os dados ficam salvos em data.json, na mesma pasta.

const express = require('express');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ---------- Persistência (arquivo JSON) ----------

function loadData() {
  try {
    return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  } catch {
    return { products: [], sales: [], expenses: [], nextProductId: 1, nextSaleId: 1, nextExpenseId: 1 };
  }
}

function saveData(data) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(data, null, 2));
}

// ---------- Validação ----------

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

function validateProduct(body) {
  if (!body || typeof body.name !== 'string' || !body.name.trim()) {
    return 'O produto precisa de um nome.';
  }
  if (!isNumber(body.price) || body.price < 0) {
    return 'O preço precisa ser um número maior ou igual a zero.';
  }
  if (!isNumber(body.cost) || body.cost < 0) {
    return 'O custo precisa ser um número maior ou igual a zero.';
  }
  if (!Number.isInteger(body.stock) || body.stock < 0) {
    return 'O estoque precisa ser um número inteiro maior ou igual a zero.';
  }
  if (body.minStock !== undefined && (!Number.isInteger(body.minStock) || body.minStock < 0)) {
    return 'O estoque mínimo precisa ser um número inteiro maior ou igual a zero.';
  }
  return null;
}

// ---------- Produtos ----------

// GET /api/products — lista todos os produtos
app.get('/api/products', (req, res) => {
  const data = loadData();
  res.json(data.products);
});

// GET /api/products/:id — busca um produto
app.get('/api/products/:id', (req, res) => {
  const data = loadData();
  const product = data.products.find((p) => p.id === Number(req.params.id));
  if (!product) return res.status(404).json({ error: 'Produto não encontrado.' });
  res.json(product);
});

// POST /api/products — cadastra um produto
app.post('/api/products', (req, res) => {
  const error = validateProduct(req.body);
  if (error) return res.status(400).json({ error });

  const data = loadData();
  const product = {
    id: data.nextProductId++,
    name: req.body.name.trim(),
    category: req.body.category || 'Geral',
    barcode: req.body.barcode || '',
    cost: req.body.cost,
    price: req.body.price,
    stock: req.body.stock,
    minStock: Number.isInteger(req.body.minStock) ? req.body.minStock : 0,
    createdAt: new Date().toISOString(),
  };
  data.products.push(product);
  saveData(data);
  res.status(201).json(product);
});

// PUT /api/products/:id — atualiza um produto
app.put('/api/products/:id', (req, res) => {
  const error = validateProduct(req.body);
  if (error) return res.status(400).json({ error });

  const data = loadData();
  const product = data.products.find((p) => p.id === Number(req.params.id));
  if (!product) return res.status(404).json({ error: 'Produto não encontrado.' });

  Object.assign(product, {
    name: req.body.name.trim(),
    category: req.body.category || 'Geral',
    barcode: req.body.barcode || '',
    cost: req.body.cost,
    price: req.body.price,
    stock: req.body.stock,
    minStock: Number.isInteger(req.body.minStock) ? req.body.minStock : 0,
  });
  saveData(data);
  res.json(product);
});

// DELETE /api/products/:id — remove um produto
app.delete('/api/products/:id', (req, res) => {
  const data = loadData();
  const index = data.products.findIndex((p) => p.id === Number(req.params.id));
  if (index === -1) return res.status(404).json({ error: 'Produto não encontrado.' });
  data.products.splice(index, 1);
  saveData(data);
  res.status(204).send();
});

// ---------- Alerta de estoque mínimo e lista de compras ----------

// Monta a lista de compras sugerida: produtos no estoque mínimo ou abaixo
// dele, do mais urgente para o menos urgente. A quantidade sugerida repõe
// até o dobro do mínimo (pelo menos 1 unidade), com o custo estimado.
function buildShoppingList(products) {
  const items = products
    .filter((p) => p.stock <= (p.minStock || 0))
    .map((p) => {
      const minStock = p.minStock || 0;
      const suggestedQuantity = Math.max(minStock * 2 - p.stock, 1);
      return {
        productId: p.id,
        name: p.name,
        category: p.category,
        stock: p.stock,
        minStock,
        suggestedQuantity,
        unitCost: p.cost,
        estimatedCost: suggestedQuantity * p.cost,
      };
    })
    .sort((a, b) => {
      const ratioA = a.minStock > 0 ? a.stock / a.minStock : 0;
      const ratioB = b.minStock > 0 ? b.stock / b.minStock : 0;
      return ratioA - ratioB || a.stock - b.stock || a.name.localeCompare(b.name, 'pt-BR');
    });
  return {
    items,
    count: items.length,
    totalEstimatedCost: items.reduce((sum, item) => sum + item.estimatedCost, 0),
  };
}

// GET /api/shopping-list — alerta de estoque mínimo + lista de compras sugerida
app.get('/api/shopping-list', (req, res) => {
  const data = loadData();
  res.json(buildShoppingList(data.products));
});

// ---------- Vendas ----------

// GET /api/sales — lista as vendas (com itens)
app.get('/api/sales', (req, res) => {
  const data = loadData();
  res.json(data.sales);
});

// POST /api/sales — registra uma venda e baixa o estoque
// body: { items: [{ productId, quantity }], payment: "dinheiro" | "pix" | "cartao" | "fiado" }
app.post('/api/sales', (req, res) => {
  const { items, payment } = req.body || {};
  if (!Array.isArray(items) || items.length === 0) {
    return res.status(400).json({ error: 'A venda precisa de pelo menos um item.' });
  }
  if (!['dinheiro', 'pix', 'cartao', 'fiado'].includes(payment)) {
    return res.status(400).json({ error: 'Forma de pagamento inválida.' });
  }

  const data = loadData();
  const saleItems = [];

  for (const item of items) {
    const product = data.products.find((p) => p.id === Number(item.productId));
    if (!product) {
      return res.status(400).json({ error: `Produto ${item.productId} não encontrado.` });
    }
    if (!Number.isInteger(item.quantity) || item.quantity <= 0) {
      return res.status(400).json({ error: 'A quantidade precisa ser um número inteiro maior que zero.' });
    }
    if (product.stock < item.quantity) {
      return res.status(400).json({ error: `Estoque insuficiente para ${product.name}.` });
    }
    saleItems.push({
      productId: product.id,
      name: product.name,
      price: product.price,
      quantity: item.quantity,
      subtotal: product.price * item.quantity,
    });
  }

  // Baixa o estoque só depois de validar todos os itens
  for (const item of saleItems) {
    const product = data.products.find((p) => p.id === item.productId);
    product.stock -= item.quantity;
  }

  const total = saleItems.reduce((sum, item) => sum + item.subtotal, 0);
  const sale = {
    id: data.nextSaleId++,
    items: saleItems,
    total,
    payment,
    createdAt: new Date().toISOString(),
    cancelled: false,
  };
  data.sales.push(sale);
  saveData(data);
  res.status(201).json(sale);
});

// POST /api/sales/:id/cancel — cancela uma venda e devolve o estoque
app.post('/api/sales/:id/cancel', (req, res) => {
  const data = loadData();
  const sale = data.sales.find((s) => s.id === Number(req.params.id));
  if (!sale) return res.status(404).json({ error: 'Venda não encontrada.' });
  if (sale.cancelled) return res.status(400).json({ error: 'Essa venda já foi cancelada.' });

  for (const item of sale.items) {
    const product = data.products.find((p) => p.id === item.productId);
    if (product) product.stock += item.quantity;
  }
  sale.cancelled = true;
  saveData(data);
  res.json(sale);
});

// ---------- Despesas (Caixa) ----------

// GET /api/expenses — lista as despesas
app.get('/api/expenses', (req, res) => {
  const data = loadData();
  res.json(data.expenses);
});

// POST /api/expenses — lança uma despesa
app.post('/api/expenses', (req, res) => {
  const { description, amount } = req.body || {};
  if (typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({ error: 'A despesa precisa de uma descrição.' });
  }
  if (!isNumber(amount) || amount <= 0) {
    return res.status(400).json({ error: 'O valor precisa ser um número maior que zero.' });
  }

  const data = loadData();
  const expense = {
    id: data.nextExpenseId++,
    description: description.trim(),
    amount,
    createdAt: new Date().toISOString(),
  };
  data.expenses.push(expense);
  saveData(data);
  res.status(201).json(expense);
});

// ---------- Relatório ----------

// GET /api/report — últimos 7 dias, vendas por categoria e por pagamento, top produtos
app.get('/api/report', (req, res) => {
  const data = loadData();
  const activeSales = data.sales.filter((s) => !s.cancelled);

  // Últimos 7 dias (incluindo hoje)
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toISOString().slice(0, 10));
  }
  const daily = days.map((day) => ({
    day,
    label: new Date(`${day}T12:00:00`).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit' }),
    total: activeSales
      .filter((s) => s.createdAt.slice(0, 10) === day)
      .reduce((sum, s) => sum + s.total, 0),
  }));

  // Vendas por categoria e top produtos
  const byCategory = {};
  const byProduct = {};
  for (const sale of activeSales) {
    for (const item of sale.items) {
      const product = data.products.find((p) => p.id === item.productId);
      const category = product ? product.category : 'Geral';
      byCategory[category] = (byCategory[category] || 0) + item.subtotal;
      byProduct[item.name] = (byProduct[item.name] || 0) + item.quantity;
    }
  }
  const topProducts = Object.entries(byProduct)
    .map(([name, quantity]) => ({ name, quantity }))
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  // Vendas por forma de pagamento
  const byPayment = {};
  for (const sale of activeSales) {
    byPayment[sale.payment] = (byPayment[sale.payment] || 0) + sale.total;
  }

  res.json({ daily, byCategory, topProducts, byPayment });
});

// GET /api/report/monthly?month=YYYY-MM — relatório do mês:
// total de vendas, total de despesas, lucro, produtos mais vendidos,
// vendas por categoria e por forma de pagamento.
// Sem o parâmetro month, usa o mês atual. Vendas canceladas não contam.
app.get('/api/report/monthly', (req, res) => {
  const month = req.query.month || new Date().toISOString().slice(0, 7);
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
    return res.status(400).json({ error: 'O mês precisa estar no formato AAAA-MM.' });
  }

  const data = loadData();
  const monthSales = data.sales.filter(
    (s) => !s.cancelled && s.createdAt.slice(0, 7) === month
  );
  const totalSales = monthSales.reduce((sum, s) => sum + s.total, 0);
  const totalExpenses = data.expenses
    .filter((e) => e.createdAt.slice(0, 7) === month)
    .reduce((sum, e) => sum + e.amount, 0);

  // Produtos mais vendidos no mês (quantidade e valor)
  const byProduct = {};
  const byCategory = {};
  for (const sale of monthSales) {
    for (const item of sale.items) {
      const product = data.products.find((p) => p.id === item.productId);
      const category = product ? product.category : 'Geral';
      byCategory[category] = (byCategory[category] || 0) + item.subtotal;
      if (!byProduct[item.name]) byProduct[item.name] = { name: item.name, quantity: 0, total: 0 };
      byProduct[item.name].quantity += item.quantity;
      byProduct[item.name].total += item.subtotal;
    }
  }
  const topProducts = Object.values(byProduct)
    .sort((a, b) => b.quantity - a.quantity)
    .slice(0, 5);

  // Vendas por forma de pagamento
  const byPayment = {};
  for (const sale of monthSales) {
    byPayment[sale.payment] = (byPayment[sale.payment] || 0) + sale.total;
  }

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
});

// ---------- Resumo ----------

// GET /api/summary — vendido hoje, vendas do mês, despesas do mês, saldo e valor em estoque
app.get('/api/summary', (req, res) => {
  const data = loadData();
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const month = today.slice(0, 7);

  const activeSales = data.sales.filter((s) => !s.cancelled);
  const soldToday = activeSales
    .filter((s) => s.createdAt.slice(0, 10) === today)
    .reduce((sum, s) => sum + s.total, 0);
  const soldMonth = activeSales
    .filter((s) => s.createdAt.slice(0, 7) === month)
    .reduce((sum, s) => sum + s.total, 0);
  const expensesMonth = data.expenses
    .filter((e) => e.createdAt.slice(0, 7) === month)
    .reduce((sum, e) => sum + e.amount, 0);
  const stockValue = data.products.reduce((sum, p) => sum + p.cost * p.stock, 0);
  const lowStock = data.products.filter((p) => p.stock <= p.minStock);

  res.json({
    soldToday,
    soldMonth,
    expensesMonth,
    balance: soldMonth - expensesMonth,
    stockValue,
    lowStock,
    lowStockCount: lowStock.length,
    productsCount: data.products.length,
    salesCount: activeSales.length,
  });
});

app.listen(PORT, () => {
  console.log(`MercadoGest rodando em http://localhost:${PORT}`);
});

module.exports = app;
