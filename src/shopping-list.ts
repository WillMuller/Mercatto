import type { Product, ShoppingList, ShoppingListItem } from './types';

// Monta a lista de compras sugerida: produtos no estoque mínimo ou abaixo
// dele, do mais urgente para o menos urgente. A quantidade sugerida repõe
// até o dobro do mínimo (pelo menos 1 unidade), com o custo estimado.
export function buildShoppingList(products: Product[]): ShoppingList {
  const items: ShoppingListItem[] = products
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
      return (
        ratioA - ratioB ||
        a.stock - b.stock ||
        a.name.localeCompare(b.name, 'pt-BR')
      );
    });
  return {
    items,
    count: items.length,
    totalEstimatedCost: items.reduce((sum, item) => sum + item.estimatedCost, 0),
  };
}
