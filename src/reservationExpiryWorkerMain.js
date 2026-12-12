import dotenv from "dotenv";

import { validateEnv } from "./config/env.js";
import { loadAppConfig } from "./config/appConfig.js";
import { closeDB, connectMarketplaceDB } from "./config/db.js";
import { createCheckoutService } from "./features/checkout/checkoutService.js";
import { startReservationExpiryWorker } from "./features/checkout/reservationExpiryWorker.js";

dotenv.config();
validateEnv();

const config = loadAppConfig();
const checkoutService = createCheckoutService({
    getDb: connectMarketplaceDB,
    reservationMinutes: config.inventoryReservationMinutes
});
const stopWorker = startReservationExpiryWorker(checkoutService, {
    onError: (error) => console.error(JSON.stringify({
        level: "error",
        message: "Reservation expiry worker failed",
        errorName: error?.name,
        errorCode: error?.code
    }))
});
let shuttingDown = false;

async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(JSON.stringify({ level: "info", message: `Received ${signal}, stopping reservation expiry worker` }));

    try {
        await stopWorker();
        await closeDB();
    } catch (error) {
        console.error(JSON.stringify({
            level: "error",
            message: "Reservation expiry worker shutdown failed",
            errorName: error?.name,
            errorCode: error?.code
        }));
        process.exit(1);
    }
}

process.on("SIGINT", () => { void shutdown("SIGINT"); });
process.on("SIGTERM", () => { void shutdown("SIGTERM"); });
