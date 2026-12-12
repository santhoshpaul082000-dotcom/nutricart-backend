export function startReservationExpiryWorker(checkoutService, { intervalMs = 30_000, onError = () => {} } = {}) {
    let activePoll;
    const poll = () => {
        if (activePoll) return activePoll;
        activePoll = Promise.resolve()
            .then(() => checkoutService.expireDueReservations())
            .catch((error) => { onError(error); })
            .finally(() => { activePoll = undefined; });
        return activePoll;
    };
    void poll();
    const timer = setInterval(() => { void poll(); }, intervalMs);
    timer.unref?.();
    return async () => {
        clearInterval(timer);
        await activePoll;
    };
}
