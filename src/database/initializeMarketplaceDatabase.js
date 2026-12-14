import { MARKETPLACE_INDEXES } from "./indexes.js";
import { MARKETPLACE_COLLECTION_SCHEMAS, MARKETPLACE_COLLECTION_NAMES } from "./schemas.js";

async function collectionExists(db, name) {
    return (await db.listCollections({ name }, { nameOnly: true }).toArray()).length > 0;
}

async function removeLegacySingleSessionIndex(db) {
    const collection = db.collection("sessions");
    if (typeof collection.listIndexes !== "function" || typeof collection.dropIndex !== "function") return false;
    const indexes = await collection.listIndexes().toArray();
    const isLegacyIndex = (entry) => {
        if (entry.name === "uq_sessions_one_active_per_user") return true;
        if (entry.unique !== true || entry.key?.userId !== 1) return false;
        const keyFields = Object.keys(entry.key);
        return keyFields.length === 1
            || (keyFields.length === 2 && entry.key.active === 1)
            || entry.partialFilterExpression?.active === true;
    };
    const legacyIndexes = indexes.filter(isLegacyIndex);
    for (const legacyIndex of legacyIndexes) await collection.dropIndex(legacyIndex.name);
    return legacyIndexes.length > 0;
}

export async function initializeMarketplaceDatabase(db) {
    for (const name of MARKETPLACE_COLLECTION_NAMES) {
        const validator = MARKETPLACE_COLLECTION_SCHEMAS[name];

        if (!(await collectionExists(db, name))) {
            try {
                await db.createCollection(name, {
                    validator,
                    validationLevel: "strict",
                    validationAction: "error"
                });
            } catch (error) {
                if (error.code !== 48) throw error;
            }
        }

        await db.command({
            collMod: name,
            validator,
            validationLevel: "strict",
            validationAction: "error"
        });
        if (name === "sessions") await removeLegacySingleSessionIndex(db);
        await db.collection(name).createIndexes(MARKETPLACE_INDEXES[name] || []);
    }

    return { collections: MARKETPLACE_COLLECTION_NAMES.length };
}
