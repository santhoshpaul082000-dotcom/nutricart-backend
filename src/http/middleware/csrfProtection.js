import { tokensMatch } from "../../features/auth/authTokens.js";
import { CSRF_COOKIE } from "../../features/auth/authTokens.js";
import { readCookies } from "./authentication.js";

export function createSameOriginMiddleware(allowedOrigin) {
    const allowedOrigins = (Array.isArray(allowedOrigin) ? allowedOrigin : [allowedOrigin]).filter(Boolean);
    return (req, res, next) => {
        if (!allowedOrigins.includes(req.get("Origin"))) {
            return res.status(403).json({ type: "about:blank", title: "Forbidden", status: 403, detail: "Request origin is not allowed." });
        }
        next();
    };
}

export function csrfProtection(req, res, next) {
    const cookieToken = readCookies(req.headers.cookie)[CSRF_COOKIE];
    const headerToken = req.get("X-CSRF-Token");
    if (!cookieToken || !headerToken || !tokensMatch(cookieToken, headerToken)) {
        return res.status(403).json({ type: "about:blank", title: "Forbidden", status: 403, detail: "CSRF validation failed." });
    }
    next();
}
