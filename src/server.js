import dotenv from "dotenv";
import {
    ChatGoogleGenerativeAI,
    GoogleGenerativeAIEmbeddings
} from "@langchain/google-genai";

import { validateEnv } from "./config/env.js";
import { loadAppConfig } from "./config/appConfig.js";
import { closeDB, connectMarketplaceDB } from "./config/db.js";
import { createApp } from "./app.js";
import { startReservationExpiryWorker } from "./features/checkout/reservationExpiryWorker.js";

dotenv.config();
validateEnv();

const config = loadAppConfig();
const llm = new ChatGoogleGenerativeAI({
    model: process.env.LLM_MODEL,
    apiKey: process.env.GOOGLE_API_KEY,
    temperature: 0
});
const embeddings = new GoogleGenerativeAIEmbeddings({
    model: process.env.EMBEDDING_MODEL,
    apiKey: process.env.GOOGLE_API_KEY
});
const createAIModel = ({ model, temperature, maxTokens }) => new ChatGoogleGenerativeAI({
    model,
    apiKey: process.env.GOOGLE_API_KEY,
    temperature,
    maxOutputTokens: maxTokens
});

const app = createApp({
    llm,
    embeddings,
    createAIModel,
    config,
    getMarketplaceDb: connectMarketplaceDB
});
const server = app.listen(config.port, "0.0.0.0", () => {
    console.log(JSON.stringify({ level: "info", message: `RAG API listening on port ${config.port}` }));
});
const stopReservationExpiry = app.locals.checkoutService && process.env.RUN_RESERVATION_EXPIRY_WORKER !== "false"
    ? startReservationExpiryWorker(app.locals.checkoutService, {
        onError: (error) => console.error(JSON.stringify({
            level: "error",
            message: "Reservation expiry worker failed",
            errorName: error?.name,
            errorCode: error?.code
        }))
    })
    : async () => {};
let shuttingDown = false;

async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(JSON.stringify({ level: "info", message: `Received ${signal}, shutting down...` }));

    const serverClosed = new Promise((resolve, reject) => {
        server.close((error) => error ? reject(error) : resolve());
    });
    try {
        await Promise.all([stopReservationExpiry(), serverClosed]);
        await closeDB();
        process.exit(0);
    } catch (error) {
        console.error(JSON.stringify({
            level: "error",
            message: "API shutdown failed",
            errorName: error?.name,
            errorCode: error?.code
        }));
        process.exit(1);
    }
}

process.on("SIGINT", () => { void shutdown("SIGINT"); });
process.on("SIGTERM", () => { void shutdown("SIGTERM"); });
