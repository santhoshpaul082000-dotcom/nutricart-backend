import assert from "node:assert/strict";
import { test } from "node:test";
import { startReservationExpiryWorker } from "../src/features/checkout/reservationExpiryWorker.js";

test("serializes expiry polls and waits for an active poll during shutdown", async () => {
    let releasePoll;
    let calls = 0;
    const activePoll = new Promise((resolve) => { releasePoll = resolve; });
    const stopWorker = startReservationExpiryWorker({
        async expireDueReservations() {
            calls += 1;
            await activePoll;
        }
    }, { intervalMs: 5 });

    await new Promise((resolve) => setTimeout(resolve, 20));
    assert.equal(calls, 1);

    let stopped = false;
    const stoppedPromise = stopWorker().then(() => { stopped = true; });
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(stopped, false);

    releasePoll();
    await stoppedPromise;
    await new Promise((resolve) => setTimeout(resolve, 10));
    assert.equal(stopped, true);
    assert.equal(calls, 1);
});
