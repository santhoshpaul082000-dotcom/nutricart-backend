export function createCorsMiddleware(allowedOrigin) {
    const allowedOrigins = (Array.isArray(allowedOrigin) ? allowedOrigin : [allowedOrigin]).filter(Boolean);
    return (req, res, next) => {
        const requestOrigin = req.get("Origin");
        if (requestOrigin && allowedOrigins.includes(requestOrigin)) {
            res.setHeader("Access-Control-Allow-Origin", requestOrigin);
            res.setHeader("Access-Control-Allow-Credentials", "true");
            res.setHeader("Vary", "Origin");
        }

        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("X-Frame-Options", "DENY");
        res.setHeader("Referrer-Policy", "no-referrer");
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type,X-Request-ID,X-CSRF-Token,Idempotency-Key");

        if (req.method === "OPTIONS") return res.sendStatus(204);
        next();
    };
}
