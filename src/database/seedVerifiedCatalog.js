import { ObjectId } from "mongodb";
import { CATEGORY_SEEDS } from "./seeds/catalogSeeds.js";
import USDA_NUTRITION_SEEDS from "./seeds/usdaNutritionSeeds.json" with { type: "json" };

const CURATED_SOURCE = "nutricart-local-food-identity-v1";
const USDA_NUTRIENTS = [
    [1008, "Energy", "kcal"],
    [1003, "Protein", "g"],
    [1005, "Carbohydrates", "g"],
    [1004, "Total fat", "g"],
    [1258, "Saturated fat", "g"],
    [1079, "Dietary fiber", "g"],
    [2000, "Total sugars", "g"],
    [1093, "Sodium", "mg"]
];

// Generic, single-ingredient foods with stable food identities.
const FOOD_SEEDS = [
    ["category:breakfast", "Rolled oats", "Rolled oats", []],
    ["category:breakfast", "Steel-cut oats", "Steel-cut oats", []],
    ["category:breakfast", "Quick oats", "Oats", []],
    ["category:pantry", "Brown rice", "Brown rice", []],
    ["category:pantry", "White rice", "White rice", []],
    ["category:pantry", "Basmati rice", "Basmati rice", []],
    ["category:pantry", "Quinoa", "Quinoa", []],
    ["category:pantry", "Pearled barley", "Barley", ["Gluten"]],
    ["category:pantry", "Millet", "Millet", []],
    ["category:pantry", "Buckwheat groats", "Buckwheat", []],
    ["category:pantry", "Amaranth grain", "Amaranth", []],
    ["category:pantry", "Bulgur wheat", "Bulgur wheat", ["Wheat", "Gluten"]],
    ["category:pantry", "Whole wheat flour", "Whole wheat flour", ["Wheat", "Gluten"]],
    ["category:pantry", "Cornmeal", "Corn", []],
    ["category:pantry", "Rye berries", "Rye", ["Gluten"]],
    ["category:pantry", "Rolled rye flakes", "Rye", ["Gluten"]],
    ["category:pantry", "Sorghum grain", "Sorghum", []],
    ["category:pantry", "Teff grain", "Teff", []],
    ["category:pantry", "Spelt berries", "Spelt", ["Gluten"]],
    ["category:pantry", "Wheat semolina", "Wheat semolina", ["Wheat", "Gluten"]],
    ["category:protein", "Dried chickpeas", "Chickpeas", []],
    ["category:protein", "Green lentils", "Green lentils", []],
    ["category:protein", "Red lentils", "Red lentils", []],
    ["category:protein", "Black beans", "Black beans", []],
    ["category:protein", "Kidney beans", "Kidney beans", []],
    ["category:protein", "Pinto beans", "Pinto beans", []],
    ["category:protein", "Cannellini beans", "Cannellini beans", []],
    ["category:protein", "Navy beans", "Navy beans", []],
    ["category:protein", "Split peas", "Split peas", []],
    ["category:protein", "Mung beans", "Mung beans", []],
    ["category:protein", "Black-eyed peas", "Black-eyed peas", []],
    ["category:protein", "Soybeans", "Soybeans", ["Soy"]],
    ["category:protein", "Fava beans", "Fava beans", []],
    ["category:protein", "Adzuki beans", "Adzuki beans", []],
    ["category:protein", "Lupini beans", "Lupini beans", ["Lupin"]],
    ["category:snacks", "Almonds", "Almonds", ["Tree nuts"]],
    ["category:snacks", "Cashews", "Cashews", ["Tree nuts"]],
    ["category:snacks", "Walnuts", "Walnuts", ["Tree nuts"]],
    ["category:snacks", "Pecans", "Pecans", ["Tree nuts"]],
    ["category:snacks", "Hazelnuts", "Hazelnuts", ["Tree nuts"]],
    ["category:snacks", "Pistachios", "Pistachios", ["Tree nuts"]],
    ["category:snacks", "Peanuts", "Peanuts", ["Peanuts"]],
    ["category:snacks", "Macadamia nuts", "Macadamia nuts", ["Tree nuts"]],
    ["category:snacks", "Brazil nuts", "Brazil nuts", ["Tree nuts"]],
    ["category:snacks", "Sunflower kernels", "Sunflower seeds", []],
    ["category:snacks", "Pumpkin seeds", "Pumpkin seeds", []],
    ["category:snacks", "Chia seeds", "Chia seeds", []],
    ["category:snacks", "Golden flaxseed", "Flaxseed", []],
    ["category:snacks", "Sesame seeds", "Sesame seeds", ["Sesame"]],
    ["category:snacks", "Hemp hearts", "Hemp seeds", []],
    ["category:produce", "Dried dates", "Dates", []],
    ["category:produce", "Dried figs", "Figs", []],
    ["category:produce", "Dried apricots", "Apricots", []],
    ["category:produce", "Dried prunes", "Plums", []],
    ["category:produce", "Raisins", "Grapes", []],
    ["category:produce", "Unsweetened dried mango", "Mango", []],
    ["category:produce", "Unsweetened dried pineapple", "Pineapple", []],
    ["category:produce", "Unsweetened dried apple", "Apples", []],
    ["category:produce", "Unsweetened dried pear", "Pears", []],
    ["category:produce", "Unsweetened dried banana", "Bananas", []],
    ["category:produce", "Dried mulberries", "Mulberries", []],
    ["category:produce", "Dried goji berries", "Goji berries", []],
    ["category:produce", "Unsweetened dried blueberries", "Blueberries", []],
    ["category:produce", "Unsweetened dried cherries", "Cherries", []],
    ["category:produce", "Unsweetened dried cranberries", "Cranberries", []],
    ["category:condiments", "Olive oil", "Olive oil", []],
    ["category:condiments", "Coconut oil", "Coconut oil", []],
    ["category:condiments", "Avocado oil", "Avocado oil", []],
    ["category:condiments", "Sesame oil", "Sesame oil", ["Sesame"]],
    ["category:condiments", "Honey", "Honey", []],
    ["category:condiments", "Maple syrup", "Maple syrup", []],
    ["category:condiments", "Blackstrap molasses", "Molasses", []],
    ["category:pantry", "Unsweetened cocoa powder", "Cocoa", []],
    ["category:pantry", "Unsweetened shredded coconut", "Coconut", []],
    ["category:pantry", "Desiccated coconut", "Coconut", []],
    ["category:pantry", "Salt", "Salt", []],
    ["category:pantry", "Sea salt", "Salt", []],
    ["category:beverages", "Black tea leaves", "Black tea", []],
    ["category:beverages", "Green tea leaves", "Green tea", []],
    ["category:beverages", "Dried chamomile flowers", "Chamomile", []],
    ["category:beverages", "Whole coffee beans", "Coffee", []],
    ["category:beverages", "Matcha green tea powder", "Green tea", []],
    ["category:pantry", "Ground cinnamon", "Cinnamon", []],
    ["category:pantry", "Ground turmeric", "Turmeric", []],
    ["category:pantry", "Ground cumin", "Cumin", []],
    ["category:pantry", "Coriander seeds", "Coriander", []],
    ["category:pantry", "Black peppercorns", "Black pepper", []],
    ["category:pantry", "Paprika", "Paprika", []],
    ["category:pantry", "Ground ginger", "Ginger", []],
    ["category:pantry", "Garlic powder", "Garlic", []],
    ["category:pantry", "Onion powder", "Onion", []],
    ["category:pantry", "Dried oregano", "Oregano", []],
    ["category:pantry", "Dried basil", "Basil", []],
    ["category:pantry", "Dried thyme", "Thyme", []],
    ["category:pantry", "Dried rosemary", "Rosemary", []],
    ["category:pantry", "Red chili flakes", "Chili pepper", []],
    ["category:pantry", "Ground cardamom", "Cardamom", []],
    ["category:pantry", "Whole cloves", "Cloves", []],
    ["category:pantry", "Fennel seeds", "Fennel", []],
    ["category:pantry", "Yellow mustard seeds", "Mustard seeds", ["Mustard"]],
];

function slugify(value) {
    return value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

export async function seedVerifiedCatalog(db, { now = () => new Date(), sellerIds } = {}) {
    if (FOOD_SEEDS.length !== 100) throw new Error(`Expected 100 curated food identities, found ${FOOD_SEEDS.length}.`);
    const approvedSellerIds = sellerIds?.length
        ? await resolveCatalogSellers(db, sellerIds)
        : await resolveCatalogSellers(db);

    const timestamp = now();
    const categoryIds = new Map();
    for (const category of CATEGORY_SEEDS) {
        await db.collection("categories").updateOne(
            { seedKey: category.seedKey },
            { $setOnInsert: { ...category, createdAt: timestamp, updatedAt: timestamp } },
            { upsert: true }
        );
        const saved = await db.collection("categories").findOne({ seedKey: category.seedKey });
        categoryIds.set(category.seedKey, saved._id);
    }

    const ingredientIds = new Map();
    for (const [, , ingredientName] of FOOD_SEEDS) {
        const normalizedName = ingredientName.toLowerCase();
        if (ingredientIds.has(normalizedName)) continue;
        const collection = db.collection("ingredients");
        let ingredient = await collection.findOne({ normalizedName });
        if (!ingredient) {
            const document = {
                _id: new ObjectId(), normalizedName, displayName: ingredientName,
                aliases: [], verificationStatus: "verified", verifiedAt: timestamp,
                createdAt: timestamp, updatedAt: timestamp
            };
            try {
                await collection.insertOne(document);
                ingredient = document;
            } catch (error) {
                if (error?.code !== 11000) throw error;
                ingredient = await collection.findOne({ normalizedName });
            }
        }
        ingredientIds.set(normalizedName, ingredient._id);
    }

    for (let index = 0; index < FOOD_SEEDS.length; index += 1) {
        const [categoryKey, title, ingredientName, allergens] = FOOD_SEEDS[index];
        const slug = slugify(title);
        const ingredientId = ingredientIds.get(ingredientName.toLowerCase());
        const labelSource = {
            provider: "curated_reference",
            sourceId: `${CURATED_SOURCE}:${slug}`,
            retrievedAt: timestamp
        };
        const product = {
            seedKey: `${CURATED_SOURCE}:${slug}`,
            sellerId: approvedSellerIds[index % approvedSellerIds.length],
            categoryId: categoryIds.get(categoryKey),
            title,
            slug: `unbranded-${slug}`,
            brand: "Unbranded",
            description: `Generic single-ingredient listing for ${title.toLowerCase()}. The 500 g pack, sample INR price, and stock are development seed values and need seller confirmation; nutrition is not supplied.`,
            productType: "standard",
            status: "published",
            approvalStatus: "approved",
            approvedAt: timestamp,
            ingredients: [{ ingredientId, position: 0, labelName: ingredientName }],
            ingredientLabel: {
                originalText: ingredientName,
                entries: [{ name: ingredientName.toLowerCase(), normalizedName: ingredientName.toLowerCase(), sourceTerm: ingredientName }],
                source: labelSource,
                evidenceReference: CURATED_SOURCE
            },
            ingredientStatus: "verified",
            allergens: allergens.map((name) => ({ name, status: "contains", sourceTerm: name })),
            allergenLabel: {
                containsStatements: allergens,
                mayContainStatements: [],
                crossContactWarnings: [],
                source: labelSource,
                evidenceReference: `${CURATED_SOURCE}:single-ingredient-allergen-mapping`
            },
            // Ingredient identity can identify known allergens, but cannot verify a
            // package label or manufacturing cross-contact statement.
            allergenStatus: "incomplete",
            verificationSource: CURATED_SOURCE,
            verificationMethod: "single_ingredient_food_identity",
            verificationReviewStatus: "not_submitted",
            verifiedAt: timestamp,
            images: [],
            demoData: false,
            updatedAt: timestamp
        };
        await db.collection("products").updateOne(
            { seedKey: product.seedKey },
            { $set: product, $setOnInsert: { _id: new ObjectId(), createdAt: timestamp } },
            { upsert: true }
        );
        const savedProduct = await db.collection("products").findOne({ seedKey: product.seedKey });
        const nutritionReference = USDA_NUTRITION_SEEDS.items[slug];
        if (!nutritionReference) throw new Error(`Missing USDA nutrition reference for ${title}.`);
        const referenceNutrients = nutritionReference.nutrients;
        const nutrientValues = USDA_NUTRIENTS
            .filter(([nutrientId]) => referenceNutrients[String(nutrientId)] !== undefined)
            .map(([nutrientId, nutrient, unit]) => ({ nutrient, amount: referenceNutrients[String(nutrientId)], unit }));
        const nutrientAmount = (nutrientId) => referenceNutrients[String(nutrientId)];
        const nutritionFacts = {
            energyKcal: nutrientAmount(1008),
            ...(nutrientAmount(1003) !== undefined ? { proteinGrams: nutrientAmount(1003) } : {}),
            ...(nutrientAmount(1005) !== undefined ? { carbohydrateGrams: nutrientAmount(1005) } : {}),
            ...(nutrientAmount(1004) !== undefined ? { fatGrams: nutrientAmount(1004) } : {}),
            ...(nutrientAmount(1093) !== undefined ? { sodiumMilligrams: nutrientAmount(1093) } : {})
        };
        const nutritionSource = `USDA FoodData Central SR Legacy (${nutritionReference.fdcId}): ${nutritionReference.referenceDescription}`;
        await db.collection("product_nutrition").updateOne(
            { productId: savedProduct._id, variantId: { $exists: false } },
            {
                $set: {
                    productId: savedProduct._id,
                    serving: { quantity: 100, unit: "g" },
                    facts: nutritionFacts,
                    measurementBasis: "per_100g",
                    nutrients: nutrientValues,
                    verificationStatus: "verified",
                    source: nutritionSource,
                    sourceUrl: `https://fdc.nal.usda.gov/food-details/${nutritionReference.fdcId}/nutrients`,
                    referenceDescription: nutritionReference.referenceDescription,
                    verifiedAt: timestamp,
                    updatedAt: timestamp
                },
                $setOnInsert: { _id: new ObjectId(), createdAt: timestamp }
            },
            { upsert: true }
        );
        const sku = `NC-${slug.toUpperCase()}`;
        const variantId = new ObjectId();
        await db.collection("product_variants").updateOne(
            { sellerId: product.sellerId, sku },
            {
                $set: {
                    productId: savedProduct._id,
                    sellerId: product.sellerId,
                    sku,
                    name: "500 g pack",
                    listingCurrency: "INR",
                    priceMinor: 4990 + (index % 20) * 250,
                    sellerDiscountMinor: 0,
                    status: "active",
                    attributes: { netQuantity: 500, unit: "g", seedData: "development" },
                    updatedAt: timestamp
                },
                $setOnInsert: { _id: variantId, createdAt: timestamp }
            },
            { upsert: true }
        );
        const savedVariant = await db.collection("product_variants").findOne({ sellerId: product.sellerId, sku });
        const lotCode = `SEED-${savedProduct._id.toString()}`;
        await db.collection("inventory_batches").updateOne(
            { sellerId: product.sellerId, variantId: savedVariant._id, lotCode },
            {
                $setOnInsert: {
                    sellerId: product.sellerId,
                    variantId: savedVariant._id,
                    lotCode,
                    receivedQuantity: 25,
                    availableQuantity: 25,
                    reservedQuantity: 0,
                    status: "active",
                    version: 0,
                    createdAt: timestamp,
                    seedData: "development"
                }
            },
            { upsert: true }
        );
    }

    return {
        seededCategories: categoryIds.size,
        seededProducts: FOOD_SEEDS.length,
        seededIngredients: ingredientIds.size,
        seededVariants: FOOD_SEEDS.length,
        seededNutritionRecords: FOOD_SEEDS.length,
        seededInventoryBatches: FOOD_SEEDS.length,
        note: "No API used. Nutrition values come from USDA FoodData Central SR Legacy generic food references per 100 g, with the exact reference named on each record; they are not brand-package label facts. Prices and stock remain development seed values pending seller confirmation."
    };
}

export async function resolveCatalogSellers(db, sellerIds) {
    const requestedIds = Array.isArray(sellerIds)
        ? sellerIds
        : (sellerIds ? [sellerIds] : []);
    const profiles = requestedIds.length
        ? await db.collection("seller_profiles").find({ _id: { $in: requestedIds.map((id) => new ObjectId(id)) }, verificationStatus: "approved" }).toArray()
        : await db.collection("seller_profiles").find({ verificationStatus: "approved" }).sort({ _id: 1 }).toArray();
    if (!profiles.length || profiles.length !== requestedIds.length && requestedIds.length) {
        throw new Error("At least one selected approved seller profile is required for the product links.");
    }
    return profiles.map((profile) => profile._id);
}
