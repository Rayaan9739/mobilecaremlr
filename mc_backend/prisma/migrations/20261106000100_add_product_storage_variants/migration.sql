ALTER TABLE "products"
ADD COLUMN IF NOT EXISTS "storageVariants" JSONB NOT NULL DEFAULT '[]'::jsonb;
