const BRL = (value) =>
  value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

async function loadSummary() {
  const res = await fetch('/api/summary');
  const data = await res.json();
  document.getElementById('soldToday').textContent = BRL(data.soldToday);
  document.getElementById('soldMonth').textContent = BRL(data.soldMonth);
  document.getElementById('expensesMonth').textContent = BRL(data.expensesMonth);
  document.getElementById('balance').textContent = BRL(data.balance);
  document.getElementById('stockValue').textContent = BRL(data.stockValue);
}

async function loadProducts() {
  const res = await fetch('/api/products');
  const products = await res.json();
  const list = document.getElementById('productList');
  list.innerHTML = products
    .map(
      (p) => `<tr>
        <td>${p.name}</td>
        <td>${p.category}</td>
        <td>${BRL(p.price)}</td>
        <td>${p.stock}${p.stock <= (p.minStock || 0) ? ' ⚠️' : ''}</td>
        <td>${p.minStock || 0}</td>
        <td><button data-delete="${p.id}">Excluir</button></td>
      </tr>`
    )
    .join('');

  const select = document.getElementById('saleProduct');
  select.innerHTML = products
    .map((p) => `<option value="${p.id}">${p.name} — ${BRL(p.price)}</option>`)
    .join('');

  list.querySelectorAll('[data-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      await fetch(`/api/products/${button.dataset.delete}`, { method: 'DELETE' });
      await refresh();
    });
  });
}

async function loadReport() {
  const res = await fetch('/api/report');
  const report = await res.json();

  const weekTotal = report.daily.reduce((sum, d) => sum + d.total, 0);
  document.getElementById('weekTotal').textContent = BRL(weekTotal);
  const best = report.daily.reduce((a, b) => (b.total > a.total ? b : a), report.daily[0]);
  document.getElementById('bestDay').textContent =
    best.total > 0 ? `${best.label} (${BRL(best.total)})` : '—';

  drawChart(report.daily);

  const categoryList = document.getElementById('byCategory');
  const categories = Object.entries(report.byCategory).sort((a, b) => b[1] - a[1]);
  categoryList.innerHTML = categories.length
    ? categories.map(([name, total]) => `<li><span>${name}</span><strong>${BRL(total)}</strong></li>`).join('')
    : '<li><span>Nenhuma venda ainda</span></li>';

  const topList = document.getElementById('topProducts');
  topList.innerHTML = report.topProducts.length
    ? report.topProducts.map((p) => `<li><span>${p.name}</span><strong>${p.quantity} un.</strong></li>`).join('')
    : '<li><span>Nenhuma venda ainda</span></li>';

  const paymentNames = { dinheiro: 'Dinheiro', pix: 'Pix', cartao: 'Cartão', fiado: 'Fiado' };
  const paymentList = document.getElementById('byPayment');
  const payments = Object.entries(report.byPayment).sort((a, b) => b[1] - a[1]);
  paymentList.innerHTML = payments.length
    ? payments.map(([key, total]) => `<li><span>${paymentNames[key] || key}</span><strong>${BRL(total)}</strong></li>`).join('')
    : '<li><span>Nenhuma venda ainda</span></li>';
}

// Gráfico de barras com gradiente, desenhado no canvas (sem dependência externa)
function drawChart(daily) {
  const canvas = document.getElementById('salesChart');
  const ctx = canvas.getContext('2d');
  const width = canvas.clientWidth;
  const height = 220;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);

  const max = Math.max(...daily.map((d) => d.total), 1);
  const barWidth = Math.min(48, (width - 40) / daily.length - 12);
  const gap = (width - barWidth * daily.length) / (daily.length + 1);
  const chartBottom = height - 28;

  daily.forEach((d, i) => {
    const barHeight = Math.max(d.total > 0 ? 6 : 0, (d.total / max) * (chartBottom - 30));
    const x = gap + i * (barWidth + gap);
    const y = chartBottom - barHeight;
    const gradient = ctx.createLinearGradient(0, y, 0, chartBottom);
    gradient.addColorStop(0, '#14b8a6');
    gradient.addColorStop(1, '#0f2a43');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.roundRect(x, y, barWidth, barHeight, [6, 6, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#1a2b3c';
    ctx.font = '600 11px system-ui';
    ctx.textAlign = 'center';
    if (d.total > 0) ctx.fillText(BRL(d.total), x + barWidth / 2, y - 6);
    ctx.fillStyle = '#5b6b7a';
    ctx.font = '11px system-ui';
    ctx.fillText(d.label, x + barWidth / 2, height - 10);
  });
}

async function loadMonthlyReport() {
  const month = document.getElementById('monthlyMonth').value;
  if (!month) return;
  const res = await fetch(`/api/report/monthly?month=${month}`);
  if (!res.ok) {
    const data = await res.json();
    document.getElementById('monthlyError').textContent = data.error || 'Não foi possível carregar o relatório.';
    return;
  }
  document.getElementById('monthlyError').textContent = '';
  const report = await res.json();

  document.getElementById('monthlySales').textContent = BRL(report.totalSales);
  document.getElementById('monthlyExpenses').textContent = BRL(report.totalExpenses);
  document.getElementById('monthlyProfit').textContent = BRL(report.profit);
  document.getElementById('monthlyCount').textContent = report.salesCount;

  const categoryList = document.getElementById('monthlyByCategory');
  const categories = Object.entries(report.byCategory).sort((a, b) => b[1] - a[1]);
  categoryList.innerHTML = categories.length
    ? categories.map(([name, total]) => `<li><span>${name}</span><strong>${BRL(total)}</strong></li>`).join('')
    : '<li><span>Nenhuma venda no mês</span></li>';

  const topList = document.getElementById('monthlyTopProducts');
  topList.innerHTML = report.topProducts.length
    ? report.topProducts.map((p) => `<li><span>${p.name}</span><strong>${p.quantity} un. (${BRL(p.total)})</strong></li>`).join('')
    : '<li><span>Nenhuma venda no mês</span></li>';

  const paymentNames = { dinheiro: 'Dinheiro', pix: 'Pix', cartao: 'Cartão', fiado: 'Fiado' };
  const paymentList = document.getElementById('monthlyByPayment');
  const payments = Object.entries(report.byPayment).sort((a, b) => b[1] - a[1]);
  paymentList.innerHTML = payments.length
    ? payments.map(([key, total]) => `<li><span>${paymentNames[key] || key}</span><strong>${BRL(total)}</strong></li>`).join('')
    : '<li><span>Nenhuma venda no mês</span></li>';
}

// Alerta de estoque mínimo + lista de compras sugerida
let shoppingData = { items: [], count: 0, totalEstimatedCost: 0 };

async function loadShoppingList() {
  const res = await fetch('/api/shopping-list');
  shoppingData = await res.json();
  const text = document.getElementById('stockAlertText');
  const table = document.getElementById('shoppingTable');
  const total = document.getElementById('shoppingTotal');
  const copyButton = document.getElementById('copyShoppingList');
  document.getElementById('stockAlert').classList.toggle('has-alert', shoppingData.count > 0);

  if (shoppingData.count === 0) {
    text.textContent = '✅ Nenhum produto no estoque mínimo. Está tudo abastecido!';
    table.hidden = true;
    total.hidden = true;
    copyButton.hidden = true;
    return;
  }

  text.textContent =
    shoppingData.count === 1
      ? '1 produto está no estoque mínimo ou abaixo dele. Veja a lista de compras sugerida:'
      : `${shoppingData.count} produtos estão no estoque mínimo ou abaixo dele. Veja a lista de compras sugerida:`;
  document.getElementById('shoppingList').innerHTML = shoppingData.items
    .map(
      (item) => `<tr>
        <td>${item.name}</td>
        <td>${item.stock}${item.stock === 0 ? ' (zerado)' : ''}</td>
        <td>${item.minStock}</td>
        <td><strong>${item.suggestedQuantity} un.</strong></td>
        <td>${BRL(item.estimatedCost)}</td>
      </tr>`
    )
    .join('');
  total.textContent = `Custo estimado da compra: ${BRL(shoppingData.totalEstimatedCost)}`;
  table.hidden = false;
  total.hidden = false;
  copyButton.hidden = false;
}

document.getElementById('copyShoppingList').addEventListener('click', async () => {
  const lines = shoppingData.items.map(
    (item) => `- ${item.name}: comprar ${item.suggestedQuantity} un. (estoque ${item.stock}, mínimo ${item.minStock})`
  );
  const text = `Lista de compras — MercadoGest\n${lines.join('\n')}\nCusto estimado: ${BRL(shoppingData.totalEstimatedCost)}`;
  const feedback = document.getElementById('copyFeedback');
  try {
    await navigator.clipboard.writeText(text);
    feedback.textContent = 'Lista copiada! É só colar onde quiser.';
  } catch {
    feedback.textContent = text;
  }
});

async function refresh() {
  await loadSummary();
  await loadShoppingList();
  await loadProducts();
  await loadReport();
  await loadMonthlyReport();
}

// Mês atual como padrão no relatório mensal
document.getElementById('monthlyMonth').value = new Date().toISOString().slice(0, 7);

document.getElementById('monthlyForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  await loadMonthlyReport();
});

document.getElementById('productForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const body = {
    name: form.name.value,
    category: form.category.value || 'Geral',
    price: Number(form.price.value),
    cost: Number(form.cost.value),
    stock: Number(form.stock.value),
    minStock: Number(form.minStock.value) || 0,
  };
  const res = await fetch('/api/products', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const data = await res.json();
    document.getElementById('formError').textContent = data.error;
    return;
  }
  document.getElementById('formError').textContent = '';
  form.reset();
  await refresh();
});

document.getElementById('saleForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const res = await fetch('/api/sales', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      items: [
        {
          productId: Number(document.getElementById('saleProduct').value),
          quantity: Number(document.getElementById('saleQty').value),
        },
      ],
      payment: document.getElementById('salePayment').value,
    }),
  });
  const data = await res.json();
  if (!res.ok) {
    document.getElementById('saleError').textContent = data.error;
    document.getElementById('saleSuccess').textContent = '';
    return;
  }
  document.getElementById('saleError').textContent = '';
  document.getElementById('saleSuccess').textContent = `Venda registrada: ${BRL(data.total)}`;
  await refresh();
});

document.getElementById('expenseForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const res = await fetch('/api/expenses', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      description: form.description.value,
      amount: Number(form.amount.value),
    }),
  });
  if (!res.ok) {
    const data = await res.json();
    document.getElementById('expenseError').textContent = data.error;
    return;
  }
  document.getElementById('expenseError').textContent = '';
  form.reset();
  await refresh();
});

refresh();
