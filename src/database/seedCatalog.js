import dotenv from "dotenv";
import { closeDB, connectMarketplaceDB } from "../config/db.js";
import { initializeMarketplaceDatabase } from "./initializeMarketplaceDatabase.js";
import { MARKETPLACE_COLLECTION_NAMES } from "./schemas.js";
import { seedVerifiedCatalog } from "./seedVerifiedCatalog.js";

dotenv.config();

try {
    const db = await connectMarketplaceDB();
    const args = process.argv.slice(2);
    let truncate = false;
    let confirmedDatabase = "";
    for (let index = 0; index < args.length; index += 1) {
        if (args[index] === "--truncate-marketplace") truncate = true;
        else if (args[index] === "--confirm-db" && args[index + 1]) confirmedDatabase = args[++index];
        else throw new Error("Usage: npm run db:seed -- [--truncate-marketplace --confirm-db <exact-database-name>]");
    }

    if (truncate) {
        if (confirmedDatabase !== db.databaseName) {
            throw new Error(`Refusing to truncate; pass --confirm-db ${db.databaseName} to confirm this exact database.`);
        }
        const sellerProfiles = await db.collection("seller_profiles").find({ verificationStatus: "approved" }).toArray();
        if (!sellerProfiles.length) throw new Error("Cannot truncate: no approved seller profiles exist to restore and link to the seeded products.");
        const users = await db.collection("users").find({ _id: { $in: sellerProfiles.map((seller) => seller.userId) } }).toArray();
        if (users.length !== sellerProfiles.length) {
            throw new Error("Cannot truncate: at least one approved seller has no matching user record.");
        }
        const beforeCounts = {};
        for (const name of MARKETPLACE_COLLECTION_NAMES) beforeCounts[name] = await db.collection(name).countDocuments({});
        console.log(JSON.stringify({ event: "marketplace_truncate_start", database: db.databaseName, beforeCounts }, null, 2));
        for (const name of MARKETPLACE_COLLECTION_NAMES) await db.collection(name).deleteMany({});
        await initializeMarketplaceDatabase(db);
        await db.collection("users").insertMany(users);
        await db.collection("seller_profiles").insertMany(sellerProfiles);
        const result = await seedVerifiedCatalog(db, { sellerIds: sellerProfiles.map((seller) => seller._id) });
        console.log(JSON.stringify({ ...result, restoredApprovedSellers: sellerProfiles.length }, null, 2));
    } else {
        await initializeMarketplaceDatabase(db);
        const result = await seedVerifiedCatalog(db);
        console.log(JSON.stringify(result, null, 2));
    }
} catch (error) {
    console.error("Catalog seed failed:", error.message);
    process.exitCode = 1;
} finally {
    await closeDB();
}
