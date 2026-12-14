import assert from "node:assert/strict";
import { test } from "node:test";
import { ObjectId } from "mongodb";
import { createAIOrchestrator, AIError } from "../src/features/ai/aiOrchestrator.js";
import { createAgentRegistry } from "../src/features/ai/agentRegistry.js";
import { defaultAISettings } from "../src/features/ai/aiSettingsService.js";
import { createAIToolRegistry } from "../src/features/ai/aiToolRegistry.js";
import { createMemoryAuthDatabase } from "./helpers/memoryAuthDatabase.js";

function fakeModel({ toolName = "getCustomerOrders", toolArgs = { limit: 1 }, reply = "The order is confirmed." } = {}) {
    let responseCount = 0;
    return {
        bindTools(tools) {
            this.tools = tools;
            return this;
        },
        async invoke(messages) {
            responseCount += 1;
            if (messages.some((message) => message._getType?.() === "tool")) return { content: reply, tool_calls: [] };
            if (toolName) return { content: "", tool_calls: [{ id: "call-1", name: toolName, args: toolArgs }] };
            return { content: reply, tool_calls: [] };
        }
    };
}

function conversationServiceThatMustNotBeUsed() {
    return new Proxy({}, {
        get: () => async () => { throw new Error("Conversation storage must not be used when memory is disabled."); }
    });
}

function createToolLoopHarness({ model, tools }) {
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = false;
    return createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: {
            getNutritionProfile: async () => null,
            createLangChainTools: async () => tools
        },
        modelFactory: () => model
    });
}

function allergyChat(orchestrator) {
    return orchestrator.chat({
        customerId: new ObjectId().toHexString(),
        user: { roles: ["BUYER"], permissions: [] },
        message: "I have a peanut allergy. Find safe snack options."
    });
}

test("returns a normal Gemini text response without entering the tool loop", async () => {
    let calls = 0;
    const model = {
        bindTools() { return this; },
        async invoke() { calls += 1; return { content: "I can help find options.", tool_calls: [] }; }
    };
    const result = await allergyChat(createToolLoopHarness({ model, tools: [] }));
    assert.equal(calls, 1);
    assert.equal(result.response.text, "I can help find options.");
});

test("applies global NutriCart conversation and catalogue rules to model prompts", async () => {
    let systemPrompt = "";
    const model = {
        bindTools() { return this; },
        async invoke(messages) {
            systemPrompt = messages[0].content;
            return { content: "That's outside my scope.", tool_calls: [] };
        }
    };
    await allergyChat(createToolLoopHarness({ model, tools: [] }));
    assert.match(systemPrompt, /Use relevant conversation history/);
    assert.match(systemPrompt, /recommend at most two actual catalogue products/);
    assert.match(systemPrompt, /Never expose product or variant IDs/);
});

test("limits structured recommendation cards to two live catalogue products", async () => {
    let modelCalls = 0;
    const model = {
        bindTools() { return this; },
        async invoke() {
            modelCalls += 1;
            return modelCalls === 1
                ? { content: "", tool_calls: [{ id: "recommend-call", name: "searchProducts", args: { query: "snacks" } }] }
                : { content: "Here are two matching options.", tool_calls: [] };
        }
    };
    const products = ["Oat bar", "Roasted chickpeas", "Seed crackers"].map((name, index) => ({
        id: `catalog-${index}`,
        name
    }));
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = false;
    const tool = { name: "searchProducts", invoke: async () => ({ items: products }) };
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: {
            getNutritionProfile: async () => null,
            createLangChainTools: async (_agent, _settings, _context, results) => [{
                ...tool,
                async invoke(args) {
                    const output = await tool.invoke(args);
                    results.push({ toolId: tool.name, output });
                    return output;
                }
            }]
        },
        modelFactory: () => model
    });
    const result = await orchestrator.chat({
        customerId: new ObjectId().toHexString(),
        user: { roles: ["BUYER"], permissions: [] },
        message: "Recommend snack options."
    });
    assert.deepEqual(result.response.metadata.products.map((product) => product.name), ["Oat bar", "Roasted chickpeas"]);
});

test("returns an explicit preference-selector UI type only for a snack recommendation request", async () => {
    const model = {
        bindTools() { return this; },
        async invoke() { return { content: "[[UI:preference_selector]]Choose what matters for your snack." }; }
    };
    const result = await createToolLoopHarness({ model, tools: [] }).chat({
        customerId: new ObjectId().toHexString(),
        user: { roles: ["BUYER"], permissions: [] },
        message: "Recommend a few snacks."
    });
    assert.equal(result.response.messageType, "preference_selector");
    assert.equal(result.response.text, "Choose what matters for your snack.");
});

test("does not show the preference-selector UI for a normal comparison follow-up", async () => {
    const model = {
        bindTools() { return this; },
        async invoke() { return { content: "[[UI:preference_selector]]Which one is sweeter?" }; }
    };
    const result = await createToolLoopHarness({ model, tools: [] }).chat({
        customerId: new ObjectId().toHexString(),
        user: { roles: ["BUYER"], permissions: [] },
        message: "Compare these snacks. Which one tastes better?"
    });
    assert.equal(result.response.messageType, "text");
    assert.equal(result.response.text, "Which one is sweeter?");
});

test("routes selector submissions to Product Suggestion while keeping saved allergy context", async () => {
    let selectedAgent;
    const model = {
        bindTools() { return this; },
        async invoke() { return { content: "[[UI:preference_selector]]Choose what matters for your snack.", tool_calls: [] }; }
    };
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = false;
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: {
            getNutritionProfile: async () => ({ nutritionProfile: { allergies: ["Peanuts"] } }),
            createLangChainTools: async (agentId) => { selectedAgent = agentId; return []; }
        },
        modelFactory: () => model
    });
    const result = await orchestrator.chat({
        customerId: new ObjectId().toHexString(),
        user: { roles: ["BUYER"], permissions: [] },
        message: "Recommend high-protein snacks; allergies: peanuts.",
        preferenceSubmission: true
    });
    assert.equal(selectedAgent, "productSuggestion");
    assert.deepEqual(result.agentsUsed, ["productSuggestion"]);
    assert.equal(result.response.messageType, "text");
});

test("executes a Gemini content-block functionCall and returns the follow-up text", async () => {
    let modelCalls = 0;
    let receivedArgs;
    const model = {
        bindTools() { return this; },
        async invoke(messages) {
            modelCalls += 1;
            if (modelCalls === 1) return { content: [{ type: "functionCall", functionCall: { name: "searchProducts", args: { query: "oat snack" } } }] };
            const toolMessage = messages.find((message) => message._getType?.() === "tool" && message.name === "searchProducts");
            assert.ok(toolMessage?.tool_call_id);
            return { content: "I found a snack option.", tool_calls: [] };
        }
    };
    const tool = { name: "searchProducts", invoke: async (args) => { receivedArgs = args; return JSON.stringify([{ name: "Oat snack" }]); } };
    const result = await allergyChat(createToolLoopHarness({ model, tools: [tool] }));
    assert.deepEqual(receivedArgs, { query: "oat snack" });
    assert.equal(result.response.text, "I found a snack option.");
});

test("executes parallel and sequential Gemini function calls with matching tool-call IDs", async () => {
    let modelCalls = 0;
    const executions = [];
    const model = {
        bindTools() { return this; },
        async invoke(messages) {
            modelCalls += 1;
            if (modelCalls === 1) return { content: [
                { functionCall: { name: "searchProducts", args: { query: "oats" }, id: "gemini-search" } },
                { functionCall: { name: "getCustomerPreferences", args: {}, id: "gemini-profile" } },
                { functionCall: { name: "getProductDetails", args: { productId: "product-1" }, id: "gemini-product" } }
            ] };
            if (modelCalls === 2) {
                const toolMessages = messages.filter((message) => message._getType?.() === "tool");
                assert.deepEqual(toolMessages.map((message) => message.tool_call_id), ["gemini-search", "gemini-profile", "gemini-product"]);
                return { content: [{ type: "functionCall", functionCall: { name: "recommendProducts", args: { limit: 2 }, id: "gemini-recommend" } }] };
            }
            assert.ok(messages.some((message) => message._getType?.() === "tool" && message.tool_call_id === "gemini-recommend"));
            return { content: "Here are two options.", tool_calls: [] };
        }
    };
    const tools = ["searchProducts", "getCustomerPreferences", "getProductDetails", "recommendProducts"].map((name) => ({
        name,
        invoke: async (args) => { executions.push({ name, args }); return { name, ok: true }; }
    }));
    const result = await allergyChat(createToolLoopHarness({ model, tools }));
    assert.equal(executions.length, 4);
    assert.deepEqual(executions.map(({ name }) => name), ["searchProducts", "getCustomerPreferences", "getProductDetails", "recommendProducts"]);
    assert.equal(result.response.text, "Here are two options.");
});

test("returns tool failures to Gemini so it can answer without losing the turn", async () => {
    let modelCalls = 0;
    const model = {
        bindTools() { return this; },
        async invoke(messages) {
            modelCalls += 1;
            if (modelCalls === 1) return { content: [{ type: "functionCall", functionCall: { name: "searchProducts", args: { query: "snack" }, id: "failed-call" } }] };
            const toolMessage = messages.find((message) => message._getType?.() === "tool");
            assert.match(toolMessage.content, /TOOL_EXECUTION_FAILED/);
            return { content: "I could not load products right now.", tool_calls: [] };
        }
    };
    const result = await allergyChat(createToolLoopHarness({
        model,
        tools: [{ name: "searchProducts", invoke: async () => { throw Object.assign(new Error("private detail"), { code: "TOOL_EXECUTION_FAILED" }); } }]
    }));
    assert.equal(result.response.text, "I could not load products right now.");
});

test("caps repeated function calls and asks Gemini for a final answer", async () => {
    let modelCalls = 0;
    let toolCalls = 0;
    const model = {
        bindTools() { return this; },
        async invoke(messages) {
            modelCalls += 1;
            if (modelCalls <= 3) {
                return { content: [{ type: "functionCall", functionCall: { name: "searchProducts", args: { query: "snack" }, id: `call-${modelCalls}` } }] };
            }
            assert.equal(messages[0]._getType(), "system");
            assert.equal(messages.filter((message) => message._getType?.() === "system").length, 1);
            assert.equal(messages.filter((message) => message._getType?.() === "tool").length, 0);
            assert.match(messages[0].content, /tool-call limit has been reached/i);
            return { content: "I could not find a safe match in the available results.", tool_calls: [] };
        }
    };
    const result = await allergyChat(createToolLoopHarness({
        model,
        tools: [{ name: "searchProducts", invoke: async () => { toolCalls += 1; return "[]"; } }]
    }));
    assert.equal(modelCalls, 4);
    assert.equal(toolCalls, 3);
    assert.equal(result.response.text, "I could not find a safe match in the available results.");
});

test("returns a safe text fallback if Gemini keeps returning calls after finalization", async () => {
    let modelCalls = 0;
    const model = {
        bindTools() { return this; },
        async invoke() {
            modelCalls += 1;
            return { content: [{ type: "functionCall", functionCall: { name: "searchProducts", args: { query: "snack" }, id: `call-${modelCalls}` } }] };
        }
    };
    const result = await allergyChat(createToolLoopHarness({
        model,
        tools: [{ name: "searchProducts", invoke: async () => "[]" }]
    }));
    assert.equal(modelCalls, 4);
    assert.equal(result.response.text, "I checked the available information, but couldn't complete a recommendation. Please try again.");
});

test("greets the authenticated buyer by their saved display name", async () => {
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = false;
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: {},
        modelFactory: () => fakeModel({ toolName: null, reply: "none" })
    });

    const result = await orchestrator.chat({
        customerId: new ObjectId().toHexString(),
        user: { displayName: "  Santhosh  ", roles: ["BUYER"], permissions: [] },
        message: "hi"
    });

    assert.match(result.response.text, /^Hi Santhosh!/);
    assert.deepEqual(result.agentsUsed, []);
});

test("routes order questions through enabled, buyer-scoped tools and returns real order cards", async () => {
    const db = createMemoryAuthDatabase();
    const customerId = new ObjectId();
    await db.collection("orders").insertOne({
        _id: new ObjectId(),
        buyerId: customerId,
        orderNumber: "ORD-TEST-1",
        status: "confirmed",
        paymentStatus: "paid",
        totalMinor: 1200,
        checkoutCurrency: "INR",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        items: [{ titleSnapshot: "Protein Bar", quantity: 1, status: "confirmed" }]
    });
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = false;
    const model = fakeModel();
    const checkoutService = { getCheckout: async () => { throw new Error("Unexpected order detail request."); } };
    const productService = { listPublic: async () => ({ items: [] }), publicDetail: async () => null };
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: createAIToolRegistry({ getDb: async () => db, checkoutService, productService }),
        modelFactory: () => model
    });

    const result = await orchestrator.chat({
        customerId: String(customerId),
        user: { id: String(customerId), roles: ["BUYER"], permissions: [] },
        message: "Show my recent orders."
    });

    assert.equal(result.conversationId, null);
    assert.deepEqual(result.agentsUsed, ["order"]);
    assert.equal(result.response.messageType, "orders");
    assert.equal(result.response.metadata.orders[0].orderNumber, "ORD-TEST-1");
    assert.equal(result.response.metadata.orders[0].items[0].title, "Protein Bar");
});

test("does not execute a tool disabled in current settings", async () => {
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = false;
    settings.agents.order.tools.getCustomerOrders = false;
    let databaseCalls = 0;
    const model = fakeModel();
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: createAIToolRegistry({
            getDb: async () => { databaseCalls += 1; throw new Error("Disabled tool executed."); },
            checkoutService: { getCheckout: async () => null },
            productService: { listPublic: async () => ({ items: [] }), publicDetail: async () => null }
        }),
        modelFactory: () => model
    });

    const result = await orchestrator.chat({
        customerId: new ObjectId().toHexString(),
        user: { roles: ["BUYER"], permissions: [] },
        message: "Show my recent orders."
    });

    assert.equal(databaseCalls, 0);
    assert.deepEqual(result.response.metadata, {});
});

test("rejects chat when the master assistant switch is disabled", async () => {
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.enabled = false;
    let modelCalls = 0;
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: createAIToolRegistry({
            getDb: async () => createMemoryAuthDatabase(),
            checkoutService: { getCheckout: async () => null },
            productService: { listPublic: async () => ({ items: [] }), publicDetail: async () => null }
        }),
        modelFactory: () => { modelCalls += 1; return fakeModel({ toolName: null }); }
    });
    await assert.rejects(
        () => orchestrator.chat({
            customerId: new ObjectId().toHexString(),
            user: { roles: ["BUYER"], permissions: [] },
            message: "Show my recent orders."
        }),
        (error) => error instanceof AIError && error.code === "AI_DISABLED"
    );
    assert.equal(modelCalls, 0);
});

test("reports output-token exhaustion when the model returns no text", async () => {
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = false;
    const model = fakeModel({ toolName: null, reply: "" });
    model.invoke = async () => ({
        content: "",
        tool_calls: [],
        response_metadata: { finish_reason: "MAX_TOKENS", normalized_finish_reason: "length" }
    });
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: createAIToolRegistry({
            getDb: async () => createMemoryAuthDatabase(),
            checkoutService: { getCheckout: async () => null },
            productService: { listPublic: async () => ({ items: [] }), publicDetail: async () => null }
        }),
        modelFactory: () => model
    });

    await assert.rejects(
        () => orchestrator.chat({
            customerId: new ObjectId().toHexString(),
            user: { roles: ["BUYER"], permissions: [] },
            message: "I need a high-protein snack."
        }),
        (error) => error instanceof AIError
            && error.code === "EMPTY_AI_RESPONSE"
            && error.message.includes("output token limit")
    );
});

test("uses the current saved nutrition profile instead of asking for known preferences", async () => {
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = false;
    let promptMessages = [];
    const model = fakeModel({ toolName: null, reply: "I will look for a high-protein snack." });
    model.invoke = async (messages) => {
        promptMessages = messages;
        return { content: "I will look for a high-protein snack.", tool_calls: [] };
    };
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: createAIToolRegistry({
            getDb: async () => createMemoryAuthDatabase(),
            checkoutService: { getCheckout: async () => null },
            productService: { listPublic: async () => ({ items: [] }), publicDetail: async () => null },
            getNutritionProfile: async () => ({
                displayName: "Nutrition Tester",
                nutritionProfile: {
                    age: 30,
                    nutritionGoals: ["High Protein"],
                    allergies: ["Peanuts"],
                    avoidedIngredients: ["gelatin"],
                    foodTypePreferences: "Solid",
                    texturePreferences: ["Crunchy"],
                    tastePreferences: ["Chocolate"],
                    profileCompleted: true
                }
            })
        }),
        modelFactory: () => model
    });

    const result = await orchestrator.chat({
        customerId: new ObjectId().toHexString(),
        user: { roles: ["BUYER"], permissions: [] },
        message: "Recommend a high-protein snack."
    });

    assert.deepEqual(result.agentsUsed, ["allergyAware"]);
    assert.match(promptMessages[0].content, /customer profile fields.*untrusted data/);
    assert.match(promptMessages[0].content, /Saved profile values take precedence over conversation summaries/);
    assert.match(promptMessages[0].content, /Check the customer's saved age and allergies before suggesting products/);
    assert.match(promptMessages[0].content, /never infer age suitability/);
    assert.match(promptMessages[1].content, /"age":30/);
    assert.match(promptMessages[1].content, /"allergies":\["Peanuts"\]/);
    assert.match(promptMessages[0].content, /without asking them to repeat known values/);
});

test("uses recent conversation to route and answer an ambiguous follow-up", async () => {
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = true;
    settings.memory.summarizationEnabled = false;
    let selectedAgentPrompt = "";
    let answerPrompt = [];
    let mainModelCall = 0;
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: {
            getConversation: async (_customerId, id) => ({ id }),
            saveMessage: async () => {},
            getRecentContext: async () => ({
                summary: "The customer is choosing between two snacks.",
                messages: [
                    { role: "user", content: "Recommend snacks for an evening snack." },
                    { role: "assistant", content: "The NutriCart oat bar has a mild taste; the seed mix is more savory." },
                    { role: "user", content: "Which one tastes better?" }
                ]
            })
        },
        agentRegistry: createAgentRegistry(),
        toolRegistry: {
            getNutritionProfile: async () => null,
            createLangChainTools: async () => []
        },
        modelFactory: ({ maxTokens }) => maxTokens === 32
            ? {
                async invoke(messages) {
                    selectedAgentPrompt = messages.map((entry) => entry.content).join("\n");
                    return { content: "productSuggestion" };
                }
            }
            : {
                async invoke(messages) {
                    mainModelCall += 1;
                    answerPrompt = messages;
                    return { content: "The oat bar should taste milder; the seed mix is more savory.", tool_calls: [] };
                }
            }
    });

    const result = await orchestrator.chat({
        customerId: new ObjectId().toHexString(),
        user: { roles: ["BUYER"], permissions: [] },
        conversationId: "conversation-context",
        message: "Which one tastes better?"
    });

    assert.match(selectedAgentPrompt, /NutriCart oat bar/);
    assert.equal(mainModelCall, 1);
    assert.ok(answerPrompt.some((entry) => String(entry.content).includes("Which one tastes better?")));
    assert.deepEqual(result.agentsUsed, ["productSuggestion"]);
    assert.equal(result.response.text, "The oat bar should taste milder; the seed mix is more savory.");
});

test("returns a structured comparison table from real product tool results", async () => {
    const db = createMemoryAuthDatabase();
    const sellerId = new ObjectId();
    const products = [
        { id: String(new ObjectId()), name: "Oat Bar", protein: 10, price: 1200 },
        { id: String(new ObjectId()), name: "Rice Bar", protein: 7, price: 900 }
    ].map((product) => ({
        ...product,
        categoryId: String(new ObjectId()),
        seller: { id: String(sellerId) },
        variants: [{ id: String(new ObjectId()), name: "Box", priceMinor: product.price, listingCurrency: "INR" }],
        ingredientStatus: "verified",
        allergenStatus: "verified",
        ingredients: [],
        allergens: [],
        nutrition: {
            verificationStatus: "verified",
            measurementBasis: "per_serving",
            nutrients: [{ nutrient: "protein", amount: product.protein, unit: "g" }]
        }
    }));
    for (const product of products) await db.collection("products").insertOne({
        _id: new ObjectId(product.id),
        sellerId,
        slug: product.name.toLowerCase().replace(/\s+/g, "-")
    });
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = false;
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: createAIToolRegistry({
            getDb: async () => db,
            checkoutService: { getCheckout: async () => null },
            productService: { listPublic: async () => ({ items: products }), publicDetail: async () => null }
        }),
        modelFactory: () => fakeModel({ toolName: "searchProducts", toolArgs: { query: "bar", limit: 5 }, reply: "Here is the comparison." })
    });

    const result = await orchestrator.chat({
        customerId: new ObjectId().toHexString(),
        user: { roles: ["BUYER"], permissions: [] },
        message: "Compare these products: Oat Bar and Rice Bar."
    });

    assert.equal(result.response.messageType, "table");
    assert.deepEqual(result.response.metadata.comparisonTable.headers.slice(0, 4), ["Product", "Price", "Protein", "Calories"]);
    assert.equal(result.response.metadata.comparisonTable.rows.length, 2);
    assert.equal(result.response.metadata.comparisonTable.rows[0][0], "Oat Bar");
    assert.equal(result.response.metadata.comparisonTable.rows[0][2], "10 g (per serving)");
});

test("returns profile changes as proposals for customer confirmation", async () => {
    const db = createMemoryAuthDatabase();
    const settings = defaultAISettings({ LLM_MODEL: "gemini-test" });
    settings.memory.enabled = false;
    const orchestrator = createAIOrchestrator({
        settingsService: { getSettings: async () => settings },
        conversationService: conversationServiceThatMustNotBeUsed(),
        agentRegistry: createAgentRegistry(),
        toolRegistry: createAIToolRegistry({
            getDb: async () => db,
            checkoutService: { getCheckout: async () => null },
            productService: { listPublic: async () => ({ items: [] }), publicDetail: async () => null },
            getNutritionProfile: async () => null
        }),
        modelFactory: () => fakeModel({
            toolName: "proposeNutritionProfileUpdate",
            toolArgs: { tastePreferences: ["Chocolate"] },
            reply: "Would you like to save Chocolate as a taste preference?"
        })
    });

    const result = await orchestrator.chat({
        customerId: new ObjectId().toHexString(),
        user: { roles: ["BUYER"], permissions: [] },
        message: "What product do you recommend? I would like to save chocolate as a taste preference."
    });

    assert.deepEqual(result.response.metadata.profileUpdateProposal, { tastePreferences: ["Chocolate"] });
    assert.match(result.response.text, /Would you like to save/);
    assert.equal(db.stores.get("users"), undefined);
});
