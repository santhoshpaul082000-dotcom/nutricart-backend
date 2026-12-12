import { askQuestionService } from "../services/ragService.js";
import { pingDB } from "../config/db.js";

export async function healthCheck(req, res) {
    try {
        await pingDB();
        return res.status(200).json({
            status: "ok",
            message: "RAG API is running!"
        });
    } catch (error) {
        console.error(JSON.stringify({
            level: "error",
            message: "Health check database ping failed",
            errorName: error?.name,
            errorCode: error?.code,
            requestId: req.requestId
        }));
        return res.status(503).json({
            status: "error",
            message: "Database unavailable"
        });
    }
}

export function createAskQuestionController({
    llm,
    embeddings,
    askService = askQuestionService
}) {
    return async (req, res) => {
        try {
            const { question } = req.body || {};

            if (typeof question !== "string" || !question.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Question is required"
                });
            }

            const result = await askService({
                question: question.trim(),
                llm,
                embeddings
            });

            if (!result?.ok) {
                return res.status(result?.status || 404).json({
                    success: false,
                    message: result?.message || "No answer available"
                });
            }

            return res.status(200).json({
                success: true,
                question: question.trim(),
                answer: result.answer
            });
        } catch (error) {
            console.error(JSON.stringify({
                level: "error",
                message: "RAG API Error",
                errorName: error?.name,
                errorCode: error?.code
            }));

            return res.status(500).json({
                success: false,
                message: "Internal server error"
            });
        }
    };
}
