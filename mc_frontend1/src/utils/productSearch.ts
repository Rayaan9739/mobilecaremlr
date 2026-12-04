import type { Product } from "@/contexts/ProductContext";

export function searchProductsWithFallback(
  products: Product[],
  searchTerm: string,
): Product[] {
  const query = searchTerm.trim().toLowerCase();
  if (!query) return [];

  const matchesQuery = (product: Product) =>
    [
      product.name,
      product.brand,
      product.category,
      product.colorName,
      product.storageOption,
      ...(product.storageVariants || []).flatMap((storage) => [
        storage.storage,
        ...(storage.colorVariants || []).map((color) => color.name),
      ]),
      ...(product.colorVariants || []).map((color) =>
        [
          color.name,
          color.hex,
          color.dotImage,
          ...(color.storageVariants || []).map((storage) =>
            [storage.storage, storage.price, storage.originalPrice].join(" "),
          ),
        ].join(" "),
      ),
    ]
      .join(" ")
      .toLowerCase()
      .includes(query);

  const exactMatches = products.filter(matchesQuery);
  if (exactMatches.length > 0) return exactMatches;

  const words = query.split(/\s+/).filter(Boolean);
  const fallbackMatches: Product[] = [];
  const seenIds = new Set<string>();

  for (let wordCount = words.length - 1; wordCount > 0; wordCount -= 1) {
    const prefix = words.slice(0, wordCount).join(" ");
    for (const product of products) {
      const id = String(product.id);
      if (seenIds.has(id) || !product.name.toLowerCase().includes(prefix))
        continue;
      seenIds.add(id);
      fallbackMatches.push(product);
    }
  }

  return fallbackMatches;
}
