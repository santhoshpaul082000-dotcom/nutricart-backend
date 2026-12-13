import assert from "node:assert/strict";
import express from "express";
import { after, before, test } from "node:test";
import { createCorsMiddleware } from "../src/http/middleware/cors.js";

const allowedOrigins = ["http://localhost:5173", "https://shop.vercel.app"];
let server;
let baseUrl;

before(async () => {
    const app = express();
    app.use(createCorsMiddleware(allowedOrigins));
    app.options("/api/auth/refresh", (_req, res) => res.sendStatus(200));
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
    if (server) await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

test("allows credentialed preflights only for exact configured origins", async () => {
    const response = await fetch(`${baseUrl}/api/auth/refresh`, {
        method: "OPTIONS",
        headers: {
            Origin: "http://localhost:5173",
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-request-id,x-csrf-token"
        }
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), "http://localhost:5173");
    assert.equal(response.headers.get("access-control-allow-credentials"), "true");
    assert.match(response.headers.get("access-control-allow-methods"), /POST/);
    assert.match(response.headers.get("access-control-allow-headers"), /X-CSRF-Token/i);
});

test("does not grant CORS access to an unconfigured origin", async () => {
    const response = await fetch(`${baseUrl}/api/auth/refresh`, {
        method: "OPTIONS",
        headers: { Origin: "https://attacker.example", "Access-Control-Request-Method": "POST" }
    });
    assert.equal(response.status, 204);
    assert.equal(response.headers.get("access-control-allow-origin"), null);
    assert.equal(response.headers.get("access-control-allow-credentials"), null);
});
