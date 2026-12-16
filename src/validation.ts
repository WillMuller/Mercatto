import { PAYMENT_METHODS } from './types';
import type { PaymentMethod, ProductInput } from './types';

// Validação de entrada: o corpo da requisição chega como unknown e só
// vira um tipo de domínio depois de passar por aqui.

function isNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function validateProduct(body: unknown): string | null {
  if (!isRecord(body) || typeof body.name !== 'string' || !body.name.trim()) {
    return 'O produto precisa de um nome.';
  }
  if (!isNumber(body.price) || body.price < 0) {
    return 'O preço precisa ser um número maior ou igual a zero.';
  }
  if (!isNumber(body.cost) || body.cost < 0) {
    return 'O custo precisa ser um número maior ou igual a zero.';
  }
  if (!Number.isInteger(body.stock) || (body.stock as number) < 0) {
    return 'O estoque precisa ser um número inteiro maior ou igual a zero.';
  }
  if (
    body.minStock !== undefined &&
    (!Number.isInteger(body.minStock) || (body.minStock as number) < 0)
  ) {
    return 'O estoque mínimo precisa ser um número inteiro maior ou igual a zero.';
  }
  if (body.category !== undefined && typeof body.category !== 'string') {
    return 'A categoria precisa ser um texto.';
  }
  if (body.barcode !== undefined && typeof body.barcode !== 'string') {
    return 'O código de barras precisa ser um texto.';
  }
  return null;
}

// Converte o corpo já validado nos dados gravados do produto.
export function productData(body: ProductInput): {
  name: string;
  category: string;
  barcode: string;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
} {
  return {
    name: body.name.trim(),
    category: (body.category || '').trim() || 'Geral',
    barcode: (body.barcode || '').trim(),
    cost: body.cost,
    price: body.price,
    stock: body.stock,
    minStock: Number.isInteger(body.minStock) ? (body.minStock as number) : 0,
  };
}

export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return (
    typeof value === 'string' &&
    (PAYMENT_METHODS as readonly string[]).includes(value)
  );
}

export function validateExpense(body: unknown): string | null {
  if (!isRecord(body) || typeof body.description !== 'string' || !body.description.trim()) {
    return 'A despesa precisa de uma descrição.';
  }
  if (!isNumber(body.amount) || body.amount <= 0) {
    return 'O valor precisa ser um número maior que zero.';
  }
  return null;
}
