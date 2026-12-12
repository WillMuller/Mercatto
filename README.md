# 🛒 MercadoGest

![Node.js](https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white)
![Testes](https://img.shields.io/badge/testes-11%20passando-brightgreen?style=for-the-badge)

Sistema completo de gestão para um mercado pequeno, em português e pensado para o celular.

API REST em **Node.js + Express**, com painel web, produtos, vendas, estoque e caixa. Os dados ficam salvos em `data.json`.

## O que faz

- **Produtos** — cadastro com categoria, código de barras, custo, preço, estoque e estoque mínimo
- **Vendas** — frente de caixa com Dinheiro, Pix, Cartão ou Fiado; o estoque baixa sozinho e dá para cancelar devolvendo o estoque
- **Caixa** — lançamento de despesas e saldo do mês
- **Resumo** — vendido hoje, vendas e despesas do mês, saldo, valor em estoque e alertas de produtos acabando
- **Relatório mensal** — escolha o mês e veja total de vendas, total de despesas, lucro, quantidade de vendas, produtos mais vendidos e vendas por categoria e por forma de pagamento

## Como rodar

```bash
npm install
npm start
```

Abra http://localhost:3000 no navegador.

## Endpoints da API

| Método | Rota | O que faz |
|--------|------|-----------|
| GET | `/api/products` | Lista os produtos |
| GET | `/api/products/:id` | Busca um produto |
| POST | `/api/products` | Cadastra um produto |
| PUT | `/api/products/:id` | Atualiza um produto |
| DELETE | `/api/products/:id` | Remove um produto |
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

São 11 testes automatizados com o test runner do próprio Node, subindo o servidor numa porta de teste com dados temporários: cadastro e validação de produtos, venda com baixa de estoque, rejeição por estoque insuficiente, cancelamento com devolução, despesas, relatório semanal e relatório mensal (vendas, despesas, lucro, top produtos e mês inválido).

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

## Autor

Willian Muller — [@WillMuller](https://github.com/WillMuller)
