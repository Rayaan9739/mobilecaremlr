# Product variants

## One admin product, many customer listings

Create and edit a model as one `Product` row. Its `storageVariants` JSON contains
the storage options; each storage contains its available `colorVariants`. The
admin form manages the storage price and each color's images and stock quantity.
Do not create a separate parent product for each storage or color.

```text
Product
└── storageVariants[]
    ├── id, storage, price, originalPrice
    └── colorVariants[]
        └── id, variantId, name, stock, images[]
```

For example, `iPhone 18 Pro Max` is one parent with a 256GB storage variant
(Burgundy and Silver) and a 512GB storage variant (Black and Blue). The public
catalog expands those relationships into four listings automatically. Each
listing uses the storage price, the selected color's images and stock, and the
stable pair ID `storageVariantId::colorVariantId`.

The shared catalog transformation powers product, category, brand, search,
featured, trending, best-selling, demo-phone, and offer product sections. It
does not write generated listings to the database. Changes and deletions in the
admin form therefore flow through to customer listings on the next product
fetch.

## Product detail and cart

Product listing links include the selected `variantId`. The detail page resolves
that pair on the parent, preselects its storage and color, and only offers colors
available for the selected storage. Switching storage updates the price, stock,
and color-specific gallery.

Cart items carry the parent `productId`, `variantId`, `storageVariantId`, and
`colorVariantId`. Checkout resolves the variant against the current parent data,
uses its server-side price and stock, and stores the selected identifiers,
storage, color, and primary image on the order item. Inventory is decremented on
the selected color/storage pair within a transaction.

The order-item variant snapshot migration is
`mc_backend/prisma/migrations/20261107000100_add_order_item_variant_snapshot/migration.sql`.
