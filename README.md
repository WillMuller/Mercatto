# 🛒 Mercatto

Sistema completo de gestão para um mercado pequeno, em português e pensado para o celular.

![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-22-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Testes](https://img.shields.io/badge/testes-16%20passando-brightgreen?style=flat)

API REST em **TypeScript + Express**, com painel web, produtos, vendas, estoque e caixa. Os dados ficam no **PostgreSQL**, acessados via **Prisma** com migrations versionadas.

## O que faz

- **Produtos** — cadastro com categoria, código de barras, custo, preço, estoque e estoque mínimo
- **Vendas** — frente de caixa com Dinheiro, Pix, Cartão ou Fiado; o estoque baixa sozinho (numa transação: ou grava tudo, ou não grava nada) e dá para cancelar devolvendo o estoque
- **Alerta de estoque mínimo** — lista de compras sugerida com urgência, quantidade para repor até o dobro do mínimo e custo estimado, pronta para copiar e mandar no WhatsApp
- **Caixa** — lançamento de despesas e saldo do mês
- **Resumo** — vendido hoje, vendas e despesas do mês, saldo, valor em estoque e alertas de produtos acabando
- **Relatório** — últimos 7 dias, vendas por categoria e por forma de pagamento e top produtos
- **Relatório mensal** — escolha o mês e veja total de vendas, total de despesas, lucro, quantidade de vendas, produtos mais vendidos e vendas por categoria e por forma de pagamento

## Como rodar

### Com Docker (app + PostgreSQL)

```bash
docker compose up --build
```

Abra http://localhost:3000 no navegador. As migrations são aplicadas sozinhas na subida do container, e o sistema começa vazio.

### Sem Docker (desenvolvimento)

Precisa de um PostgreSQL rodando. Copie `.env.example` para `.env`, ajuste a `DATABASE_URL` e:

```bash
npm install
npx prisma migrate deploy
npm run dev
```

Abra http://localhost:3000 no navegador.

Para produção: `npm run build` compila o TypeScript para `dist/` e `npm start` roda o servidor compilado.

## Estrutura

```
src/
  server.ts         sobe o servidor (Prisma + PostgreSQL)
  app.ts            rotas da API (createApp recebe o banco injetado)
  db.ts             contrato tipado do banco usado pela API
  types.ts          tipos de domínio (Product, Sale, Expense...)
  validation.ts     validação de entrada
  shopping-list.ts  alerta de estoque mínimo e lista de compras
prisma/
  schema.prisma        modelos do PostgreSQL
  schema.test.prisma   mesmos modelos em SQLite, só para os testes
  migrations/          migrations versionadas
  seed.ts              confere a conexão (o sistema começa vazio)
public/                painel web
test/                  testes automatizados
```

## Endpoints da API

| Método | Rota | O que faz |
|--------|------|-----------|
| GET | `/api/health` | Verificação de saúde da API (para monitoramento) |
| GET | `/api/products` | Lista os produtos |
| GET | `/api/products/:id` | Busca um produto |
| POST | `/api/products` | Cadastra um produto |
| PUT | `/api/products/:id` | Atualiza um produto |
| DELETE | `/api/products/:id` | Remove um produto |
| GET | `/api/shopping-list` | Alerta de estoque mínimo + lista de compras sugerida |
| GET | `/api/sales` | Lista as vendas |
| POST | `/api/sales` | Registra uma venda e baixa o estoque |
| POST | `/api/sales/:id/cancel` | Cancela uma venda e devolve o estoque |
| GET | `/api/expenses` | Lista as despesas |
| POST | `/api/expenses` | Lança uma despesa |
| GET | `/api/summary` | Resumo: vendido hoje, mês, saldo e estoque |
| GET | `/api/report` | Relatório: últimos 7 dias, por categoria, por pagamento e top produtos |
| GET | `/api/report/monthly?month=AAAA-MM` | Relatório mensal: total de vendas, despesas, lucro, top produtos, por categoria e por pagamento (sem `month`, usa o mês atual) |

## Testes

```bash
npm test
```

São 16 testes automatizados com o test runner do próprio Node, subindo a API numa porta livre com um banco SQLite temporário (mesmos modelos do Prisma, sem precisar de PostgreSQL): health check, cadastro e validação de produtos, venda com baixa de estoque, rejeição por estoque insuficiente (inclusive somando itens repetidos), cancelamento com devolução, despesas, alerta de estoque mínimo e lista de compras, relatório semanal e relatório mensal.

### Exemplo — cadastrar um produto

```bash
curl -X POST http://localhost:3000/api/products \
  -H "Content-Type: application/json" \
  -d '{"name":"Arroz 5kg","category":"Alimentos","cost":18,"price":25.9,"stock":20,"minStock":5}'
```

### Exemplo — registrar uma venda

```bash
curl -X POST http://localhost:3000/api/sales \
  -H "Content-Type: application/json" \
  -d '{"items":[{"productId":1,"quantity":2}],"payment":"pix"}'
```

## Limites conhecidos

- Sem login/autenticação: pensado para uso local ou rede interna de um mercado pequeno.
- Valores monetários usam ponto flutuante (como na versão anterior); para um caixa fiscal, o ideal seria decimal exato.
- Os relatórios somam em memória a partir das vendas do período; para um volume muito grande, valeria agregar direto no banco.

## Autor

Willian Muller — [@WillMuller](https://github.com/WillMuller)
