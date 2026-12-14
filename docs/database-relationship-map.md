# Database relationship and seed dependency map

## Scope and discovery method

This inventory is derived from the complete backend source under `src/`: database validators and indexes, direct `db.collection(...)` accesses, service/API handlers, seed scripts, workers, and aggregation pipelines. The backend uses the native MongoDB driver and JSON Schema validators in `src/database/schemas.js`; it has no Mongoose models, `ref`/`refPath`, populate calls, or virtual populations. The pipeline scan found no `$lookup`; marketplace aggregations use `$match`/`$facet`, and RAG aggregation searches its vector collection.

This is a source-code inventory, not a live database census. A read-only connection to the configured MongoDB instance did not complete, so the actual database collection list, collection counts, legacy records, and deployed indexes are not verified here. Do not treat code absence as proof that a legacy or manually created collection is absent in a database.

## Collection inventory

| Database | Collection | Declared validator/indexes | Use / source |
|---|---|---|---|
| marketplace | `users` | yes | Authentication, roles, buyer profiles, seller/stocker/admin principals |
| marketplace | `sessions` | yes | Independent authentication sessions |
| marketplace | `password_reset_tokens` | yes | Password reset lifecycle |
| marketplace | `seller_profiles` | yes | Seller business and verification profiles |
| marketplace | `seller_verification_documents` | yes | Seller verification evidence |
| marketplace | `stocker_assignments` | yes | Seller-to-stocker access and inventory assignment |
| marketplace | `categories` | yes | Catalog taxonomy |
| marketplace | `products` | yes | Product listings and embedded labels/components |
| marketplace | `product_image_assets` | yes | Product image source/storage metadata |
| marketplace | `product_variants` | yes | Seller-specific SKU, price, and variant data |
| marketplace | `ingredients` | yes | Ingredient vocabulary and verification state |
| marketplace | `product_nutrition` | yes | Product/variant nutrition records |
| marketplace | `product_label_evidence` | yes | Uploaded label evidence and review state |
| marketplace | `inventory_batches` | yes | Seller stock lots and quantities |
| marketplace | `inventory_reservations` | yes | Checkout stock reservations and batch allocations |
| marketplace | `carts` | yes | Buyer cart snapshots and variant references |
| marketplace | `orders` | yes | Financial/order snapshots and embedded order items |
| marketplace | `payment_attempts` | yes | Payment provider attempts |
| marketplace | `refunds` | yes | Refunds attached to order items and attempts |
| marketplace | `reviews` | yes | Buyer reviews tied to purchased order items |
| marketplace | `seller_ledger` | yes | Seller accounting entries |
| marketplace | `seller_monthly_statements` | yes | Seller billing statements |
| marketplace | `seller_payouts` | yes | Seller payout batches |
| marketplace | `platform_fee_settings` | yes | Global or seller-specific fee versions |
| marketplace | `audit_logs` | yes | Actor/target audit events |
| marketplace | `notifications` | yes | User notifications and string resource links |
| marketplace | `app_settings` | yes | Application settings |
| marketplace | `ai_conversations` | yes | User-owned assistant conversations |
| marketplace | `ai_messages` | yes | User- and conversation-owned messages |
| marketplace (legacy/optional) | `sellers` | no | Referenced by analytics service; schema setup creates `seller_profiles`, not this collection |
| marketplace (optional/legacy) | `nutrition_history` | no | Optional read by AI tool registry |
| marketplace (optional/legacy) | `order_tracking` | no | Optional read by AI tool registry when tracking is not embedded on order |
| RAG database | `rag_collection` | no marketplace validator | Vector document store used by RAG store/search paths; isolated by `databaseAccess.js` |

The first 29 collections are the declared marketplace schema. The four remaining names are code-level direct accesses. `sellers`, `nutrition_history`, and `order_tracking` are not created by marketplace initialization. RAG uses `rag_db` by default and must not be reset as part of a marketplace catalog reset.

## Relationship inventory

“Required” means the validator requires the field. “Optional” means the validator permits it to be absent; when present, it is intended to reference the stated collection. For embedded/snapshot relationships, the source code may preserve historical values after the referenced live entity changes. Creation order is parent before child. Deletion order is child before parent unless a row explicitly says preserve/protect.

| Source → target | Field(s) | Type / required | Creation and deletion dependency | API / worker dependencies |
|---|---|---|---|---|
| `sessions` → `users` | `userId` | many-to-one, required | User before session; session before user | auth service, authentication middleware |
| `password_reset_tokens` → `users` | `userId` | many-to-one, required | User before token; token before user | auth service |
| `seller_profiles` → `users` | `userId`; `approvedBy`, `reviewedBy`, `suspendedBy`, `payoutVerificationHistory[].reviewedBy` | one-to-one owner required; actor refs optional | User before profile; profile/actor dependents before user | seller service, auth middleware, catalog/cart |
| `seller_verification_documents` → `seller_profiles`, `users` | `sellerId`, `uploadedBy`; `reviewedBy` | required seller/uploader; optional reviewer | Seller and users before document; document before seller/user | seller service |
| `stocker_assignments` → `seller_profiles`, `users`, `inventory_batches` | `sellerId`, `stockerUserId`; `invitedBy`; `assignedInventoryIds[]` | required seller and stocker; optional inviter and assigned-batch IDs | Seller/users/batches before assignment; assignment before referenced entities | seller service, inventory service, auth middleware |
| `categories` → `categories` | `parentCategoryId` | optional self-reference | Parent before child; child before parent | catalog service, image seeder, catalog seeds |
| `products` → `seller_profiles`, `categories`, `ingredients`, `product_label_evidence`, `product_variants`, `users` | `sellerId`, `categoryId`; `ingredients[].ingredientId`; `ingredientEvidenceIds[]`; `comboComponents[].productVariantId`; `approvedBy` | seller/category required; other refs optional when present; ingredient array items require ingredient ID/position | Seller/category and component variants/ingredients/evidence before product references; dependent records before product; preserve historical order snapshots | product service, catalog/cart/checkout, image/ingredient seeders |
| `product_image_assets` → `products` | `productId` | required many-to-one | Product before asset; asset before product; external Supabase object deletion requires separate verified storage-key plan | product image seeder, catalog and AI image lookup |
| `product_variants` → `products`, `seller_profiles` | `productId`, `sellerId` | required many-to-one | Product/seller before variant; variant before product/seller | product service, cart, checkout, inventory |
| `ingredients` → `users` | `verifiedBy` | optional actor | User before verification; ingredient before user only if retaining audit meaning | product service, ingredient importer |
| `product_nutrition` → `products`, `product_variants`, `product_label_evidence`, `users` | `productId`; `variantId`; `evidenceIds[]`; `verifiedBy` | product required; others optional | Product/variant/evidence/users before record; record before referenced product/variant/evidence where safe | product service, product label seeder |
| `product_label_evidence` → `products`, `product_variants`, `users` | `productId`; `variantId`; `submittedBy`; `reviewedBy` | product and submitter required; variant/reviewer optional | Product/user/variant before evidence; evidence before product/variant/user | product service |
| `inventory_batches` → `seller_profiles`, `product_variants`, `users` | `sellerId`, `variantId`; `createdBy`, `updatedBy` | seller/variant required; actor refs optional | Seller/variant/users before batch; batch before seller/variant/user unless protected by order history | inventory service, checkout, payments, analytics, expiry worker |
| `inventory_reservations` → `users`, `orders`, `orders.items[]`, `seller_profiles`, `product_variants`, `inventory_batches` | `buyerId`, `orderId`; `allocations[].orderItemId`, `sellerId`, `variantId`, `batchId` | buyer/order required; allocations required and each allocation has all listed refs | Buyer/order and allocated items/seller/variant/batch before reservation; reservation before order only conflicts with checkout’s insert/update flow and must be handled transactionally | checkout service, payment service, reservation expiry worker |
| `carts` → `users`, `products`, `product_variants`, `seller_profiles` | `buyerId`; `items[].itemId`, `productId`, `variantId`, `sellerId` | buyer required; item variant and quantity required; remaining refs optional in validator | User/catalog before cart; cart before catalog/user | cart service, checkout service |
| `orders` → `users`, `products`, `product_variants`, `seller_profiles`, `inventory_reservations` | `buyerId`; `items[].orderItemId`, `productId`, `variantId`, `sellerId`; `reservationId` | buyer and all listed item references required; reservation optional | Users/catalog/reservation before order in checkout transaction; orders are financial records and must be protected from seed reset | checkout, payment, review, seller, analytics, AI tools |
| `payment_attempts` → `orders` | `orderId` | required many-to-one | Order before attempt; attempt before order deletion; protect | payment service |
| `refunds` → `orders`, embedded `orders.items[]`, `payment_attempts` | `orderId`, `orderItemId`, `paymentAttemptId` | all required | Order/item/payment attempt before refund; refund before parents; protect | payment service |
| `reviews` → `users`, `seller_profiles`, `products`, embedded `orders.items[]` | `buyerId`, `sellerId`, `productId`, `orderItemId`; `moderatedBy` | buyer/seller/product/order item required; moderator optional | Purchased order and related entities before review; review before parents or preserve as user-generated content | product/review service (reviews API integration is not present in inspected service set) |
| `seller_ledger` → `seller_profiles`, `orders`, embedded `orders.items[]`, `seller_monthly_statements`, `seller_payouts` | `sellerId`; `orderId`, `orderItemId`, `statementId`, `payoutId` | seller required; remaining refs optional | Seller/order before entry; statement/payout linkage may be updated later; protect as financial records | payment service writes and seller/analytics read paths; no ledger writer found in current source scan |
| `seller_monthly_statements` → `seller_profiles` | `sellerId` | required | Seller before statement; protect as financial records | seller billing/analytics paths (no generation service found in current source scan) |
| `seller_payouts` → `seller_profiles` | `sellerId` | required | Seller before payout; protect as financial records | seller payout/analytics paths (no payout provider service found in current source scan) |
| `platform_fee_settings` → `seller_profiles`, `users` | `sellerId`; `createdBy` | seller ref conditional for seller scope; creator required | Seller/user before settings; preserve configuration history | no direct feature service found in current collection-use scan |
| `audit_logs` → `users` | `actorId`; `targetType` + string `targetId` | optional actor; polymorphic target is not an ObjectId constraint | Actor/target may be deleted while audit record must remain; preserve | catalog, seller, inventory services |
| `notifications` → `users` | `userId`; `resourceType` + string `resourceId` | required user; resource link polymorphic/string | User before notification; preserve user-generated/operational notifications | collection declared; no direct writer found in source scan |
| `ai_conversations` → `users` | `customerId` | required | User before conversation; conversation before user, unless preserving user data | AI conversation service |
| `ai_messages` → `ai_conversations`, `users` | `conversationId`, `customerId` | both required | Conversation/user before message; message before conversation/user | AI conversation service |
| optional `nutrition_history` → `users` | query field `customerId` | inferred query relationship, no validator/schema | Not created by source initializer; inventory before reset requires live discovery | AI tool registry optional lookup |
| optional `order_tracking` → `orders` | query uses `orderId` | inferred lookup relationship, no validator/schema | Not created by source initializer; inventory before reset requires live discovery | AI tool registry optional lookup |
| legacy `sellers` → `users` | query field `userId` | inferred analytics lookup, no validator/schema | Not created by source initializer; analytics currently expects this legacy shape | analytics service |
| RAG `rag_collection` | vector metadata/document payload | no marketplace FK declaration | Different database; excluded from marketplace reset | `storeDocuments.js`, `searchDocuments.js`, RAG routes/services |

### Embedded relationships and snapshot caveats

- `products.ingredients[]`, `products.comboComponents[]`, `orders.items[]`, `inventory_reservations.allocations[]`, `carts.items[]`, `seller_profiles.payoutVerificationHistory[]`, and nutrition `history[]` are embedded subdocuments, not separate collections.
- `orders.items[]` duplicates product, variant, seller IDs and immutable display/price snapshots. Those records are financially meaningful and must not be removed just because catalog seed entities are removed.
- `orders.items[].stockAllocations` is an embedded batch allocation; it is not declared to contain IDs by the validator, although checkout/payment code uses batch IDs in reservation allocations.
- `audit_logs.targetId`, `notifications.resourceId`, ledger references, and payout eligible ledger references are strings/natural keys, not enforced ObjectId references.
- Product label `source` and evidence metadata are provenance; they do not make generated or imported information verified. Seed/reset logic must preserve actual verification status and must not infer verified facts.

## API, jobs, and aggregation dependencies

| Area | Collections / dependencies | Relevant source |
|---|---|---|
| Authentication and authorization | `users`, `sessions`, `password_reset_tokens`, `seller_profiles`, `stocker_assignments` | `features/auth/authService.js`, `http/middleware/authentication.js`, auth routes |
| Seller management | seller profiles, users, verification documents, assignments, products, batches, orders, audit log | `features/seller/sellerService.js` and routes |
| Catalog | products, sellers, categories, variants, ingredients, nutrition, label evidence, audit log | `features/catalog/productService.js` and product routes |
| Images | products, categories, `product_image_assets`, external Supabase storage | `database/productImageSeeder.js`, `database/seedProductImages.js` |
| Cart | users, seller profiles, products, variants, carts | `features/cart/cartService.js` and routes |
| Checkout and reservations | carts, variants, products, sellers, inventory batches, orders, reservations | `features/checkout/checkoutService.js`, routes |
| Reservation background worker | reservations, orders, inventory batches | `features/checkout/reservationExpiryWorker.js`, `reservationExpiryWorkerMain.js`, `server.js` |
| Payments/refunds | orders, reservations, inventory batches, attempts, refunds | `features/payments/paymentService.js`, routes |
| Analytics | orders, inventory batches, products, and legacy `sellers` | `features/analytics/analyticsService.js`; Mongo pipelines are match/facet, no lookup |
| AI tools/chat | users, products, image assets, orders, optional tracking/history, conversations/messages | `features/ai/aiConversationService.js`, `aiToolRegistry.js`, `aiSettingsService.js` |
| RAG | isolated `rag_collection` | `storeDocuments.js`, `searchDocuments.js`, RAG routes/services |

## Seed writers and current reset safety

| Script | Writes | Existing seed identity / reset safety |
|---|---|---|
| `database/seedVerifiedCatalog.js` / `seedCatalog.js` | Categories, 100 generic food identities, normalized ingredients | Uses a local list with no external API. Products link to approved sellers/category/ingredient records, remain drafts, and do not invent nutrition, price, stock, or images. Optional truncate mode clears all marketplace collections, restores only existing approved seller/user records, and reseeds the catalog; `rag_db` is untouched. |
| `database/seedSellerUser.js` | Users | Helper creates seller account linked to seller profile; no general reset manifest. |
| `database/demoProductLabelSeeder.js` / `seedDemoProductLabels.js` | One demo product and variant | Exact demo product `seedKey` and variant SKU marker; rollback is bounded to those markers. Seller/category are prerequisites. |
| `database/demoCatalogLabelSeeder.js` / `seedDemoCatalogLabels.js` | Updates products | Marks synthetic label source and backs up preimages; updates existing documents, does not create catalog docs. Restore path must be honored before deleting product records. |
| `database/productIngredientSeeder.js` / `seedProductIngredients.js` | Updates product label fields; optional backups | Imports external label candidates and keeps status unverified. It is not a product generator and not a verification authority. |
| `database/productImageSeeder.js` / `seedProductImages.js` | `product_image_assets`, optionally Supabase objects | Uses product image IDs/source fingerprints and may upload external objects. Resetting DB metadata does not automatically safely remove external storage objects. |
| `storeDocuments.js` | RAG database `rag_collection` | Has a collection-wide clearing behavior for RAG ingestion. Out of scope for marketplace reset and isolated in a different DB. |

Full truncate mode prints document counts, requires the exact database name, and restores only approved seller profiles plus their user accounts before creating linked catalog records. It deletes all other marketplace records, including financial and user-generated data. Legacy bulk-seeded records are not individually distinguishable for selective cleanup.

## Reset/reseed dependency order (code-derived proposal)

### Creation order

1. `users` (admin, sellers, buyers, and any stockers), plus verified fixture identity records only.
2. `seller_profiles` and `categories` (categories can use parent-before-child ordering).
3. `ingredients` are created with stable fixture keys before products so ingredient references can resolve.
4. `products` with valid seller/category/ingredient references, explicit seed ownership marker, and visible `demoData` labeling.
5. `product_variants` for each product; combo references require their component variants first.
6. Variant-level nutrition records for the fixture catalog; these are synthetic demo values, visibly identified as such, and must not be used as real food-label evidence.
7. `inventory_batches` for variants; only needed if seeded catalog products are meant to be purchasable.
8. Other development-only, nonfinancial supporting records only when an application workflow requires them. Do not seed orders/payments/refunds/ledger/payouts/statements merely to populate collections.

### Deletion order

1. First refuse or preserve any candidate referenced by a protected/user-generated record; export exact candidates and counts to a recovery artifact.
2. Delete exact seed-owned image/evidence/nutrition records, then inventory batches, variants, and products; handle external image objects separately with exact owned keys and backup.
3. Delete seed-owned categories only after products and child categories no longer reference them.
4. Delete seed-owned seller profiles only after all eligible seed-only dependent records are removed; preserve users/accounts if they have non-seed roles or non-seed data.
5. Delete seed-owned users only after sessions/reset tokens/AI data and all non-protected dependents are proven seed-owned. Financial, order, review, audit, and other real user records block deletion.

This order describes dependencies for seed construction and selective cleanup. The current all-marketplace truncate mode uses an exact database-name confirmation and prints counts before deletion; it does not create a recovery archive.

## Current audit gaps / implementation blockers

1. Live `listCollections`, row counts, indexes, and actual document-level relationship integrity are unknown because MongoDB was unreachable in the read-only audit attempt.
2. Three marketplace collection names (`sellers`, `nutrition_history`, `order_tracking`) are accessed directly but have no declared schema/initializer. Their actual presence and data shape need live inspection before reset or migration.
3. `analyticsService.js` reads `sellers`, while seller creation and schema use `seller_profiles`; this is a legacy mismatch requiring an application decision before seeded seller analytics can be certified.
4. Current bulk seed products lack stable ownership markers, so old bulk records cannot safely be classified for deletion from repository source alone.
5. No marketplace reviews writer/listing service surfaced in the inspected backend; the reviews collection schema exists, but a review workflow cannot be certified from schema alone.
6. Seller ledger/statements/payouts are declared and indexed but their full writers/background jobs were not found in the direct collection-access scan. Do not generate such financial records in a dev seed without those business rules.

## Inventory validation targets

Before any apply mode is used, a future dry-run validator must compare live collection names to this map, classify unknown collections without deleting them, validate all listed references (including nested paths and embedded order item membership), identify protected financial/user-generated references, confirm unique indexes, and emit exact counts plus recoverable document snapshots. The current source map alone cannot report live broken-reference counts or claim a clean database.
