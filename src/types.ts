// Tipos de domínio do Mercatto.
// Os modelos do Prisma (prisma/schema.prisma) seguem estes mesmos formatos,
// então o que a API recebe e devolve é sempre tipado de ponta a ponta.

export type PaymentMethod = 'dinheiro' | 'pix' | 'cartao' | 'fiado';

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  'dinheiro',
  'pix',
  'cartao',
  'fiado',
];

export interface Product {
  id: number;
  name: string;
  category: string;
  barcode: string;
  cost: number;
  price: number;
  stock: number;
  minStock: number;
  createdAt: Date;
}

export interface ProductInput {
  name: string;
  category?: string;
  barcode?: string;
  cost: number;
  price: number;
  stock: number;
  minStock?: number;
}

export interface SaleItem {
  id: number;
  saleId: number;
  productId: number;
  name: string;
  price: number;
  quantity: number;
  subtotal: number;
}

export interface Sale {
  id: number;
  total: number;
  payment: PaymentMethod;
  cancelled: boolean;
  createdAt: Date;
  items: SaleItem[];
}

export interface SaleItemInput {
  productId: number;
  quantity: number;
}

export interface SaleInput {
  items: SaleItemInput[];
  payment: PaymentMethod;
}

export interface Expense {
  id: number;
  description: string;
  amount: number;
  createdAt: Date;
}

export interface ExpenseInput {
  description: string;
  amount: number;
}

export interface ShoppingListItem {
  productId: number;
  name: string;
  category: string;
  stock: number;
  minStock: number;
  suggestedQuantity: number;
  unitCost: number;
  estimatedCost: number;
}

export interface ShoppingList {
  items: ShoppingListItem[];
  count: number;
  totalEstimatedCost: number;
}
