import dotenv from "dotenv";
import { closeDB, connectMarketplaceDB } from "../config/db.js";
import { initializeMarketplaceDatabase } from "./initializeMarketplaceDatabase.js";
import { MARKETPLACE_COLLECTION_NAMES } from "./schemas.js";
import { seedVerifiedCatalog } from "./seedVerifiedCatalog.js";

dotenv.config();

try {
    const db = await connectMarketplaceDB();
    const args = process.argv.slice(2);
    let truncateMarketplace = false;
    let confirmedDatabase = "";
    for (let index = 0; index < args.length; index += 1) {
        if (args[index] === "--truncate-marketplace") truncateMarketplace = true;
        else if (args[index] === "--confirm-db" && args[index + 1]) confirmedDatabase = args[++index];
        else throw new Error("Usage: npm run db:seed -- [--truncate-marketplace --confirm-db <exact-database-name>]");
    }

    if (truncateMarketplace) {
        if (confirmedDatabase !== db.databaseName) {
            throw new Error(`Refusing to truncate; pass --confirm-db ${db.databaseName} to confirm this exact marketplace database.`);
        }
        const approvedSellers = await db.collection("seller_profiles")
            .find({ verificationStatus: "approved" }).toArray();
        if (!approvedSellers.length) {
            throw new Error("Cannot truncate: no approved seller profiles exist to restore and link to seeded products.");
        }
        const approvedSellerIds = approvedSellers.map((seller) => seller._id);
        const sellerUsers = await db.collection("users")
            .find({ _id: { $in: approvedSellers.map((seller) => seller.userId) } }).toArray();
        if (sellerUsers.length !== approvedSellers.length) {
            throw new Error("Cannot truncate: at least one approved seller has no matching user record.");
        }
        const adminUsers = await db.collection("users").find({ roles: "ADMIN" }).toArray();
        const usersToRestore = [...new Map([...sellerUsers, ...adminUsers].map((user) => [String(user._id), user])).values()];
        const beforeCounts = {};
        for (const name of MARKETPLACE_COLLECTION_NAMES) {
            beforeCounts[name] = await db.collection(name).countDocuments({});
        }
        console.log(JSON.stringify({
            event: "marketplace_truncate_start",
            database: db.databaseName,
            beforeCounts,
            preservedApprovedSellers: approvedSellers.length,
            preservedAdminAccounts: adminUsers.length
        }, null, 2));
        for (const name of MARKETPLACE_COLLECTION_NAMES) await db.collection(name).deleteMany({});
        await initializeMarketplaceDatabase(db);
        await db.collection("users").insertMany(usersToRestore);
        await db.collection("seller_profiles").insertMany(approvedSellers);
        const result = await seedVerifiedCatalog(db, { sellerIds: approvedSellerIds });
        console.log(JSON.stringify({
            ...result,
            truncatedMarketplaceCollections: MARKETPLACE_COLLECTION_NAMES.length,
            preservedApprovedSellers: approvedSellers.length,
            preservedAdminAccounts: adminUsers.length
        }, null, 2));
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
