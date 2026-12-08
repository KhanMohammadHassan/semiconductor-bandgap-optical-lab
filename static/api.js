/**
 * API client for the Semiconductor Optical Workbench.
 *
 * Implements 30 ms request throttling, AbortController cancellation, and
 * monotonically increasing request IDs to guarantee stale responses never
 * overwrite newer user selections. Never computes physics locally.
 */

const THROTTLE_INTERVAL_MS = 30;

export class ApiClient {
  constructor() {
    this._nextRequestId = 1;
    this._latestIssuedId = 0;
    this._latestAppliedId = 0;
    this._activeController = null;
    this._throttleTimer = null;
    this._lastDispatchTime = 0;
    this._pendingArgs = null;
  }

  async checkHealth() {
    const response = await fetch("/api/health", { cache: "no-store" });
    if (!response.ok) {
      throw new Error(`Health check failed with HTTP ${response.status}.`);
    }
    const payload = await response.json();
    if (!payload.ok) {
      throw new Error("Local backend reported unhealthy status.");
    }
    return payload;
  }

  async fetchMaterials() {
    const response = await fetch("/api/materials", { cache: "no-store" });
    const payload = await response.json();
    if (!response.ok || !payload.ok) {
      const msg = payload?.error?.message || `HTTP ${response.status}`;
      throw new Error(`Failed to load materials: ${msg}`);
    }
    return payload.materials;
  }

  /**
   * Schedule a /api/simulate request with ~30 ms trailing/leading coalescing.
   * Calls callbacks.onStart(requestId), callbacks.onSuccess(data, requestId),
   * or callbacks.onError(err, requestId).
   */
  scheduleSimulation(requestBody, callbacks, immediate = false) {
    this._pendingArgs = { requestBody, callbacks };

    if (immediate) {
      if (this._throttleTimer !== null) {
        clearTimeout(this._throttleTimer);
        this._throttleTimer = null;
      }
      this._flushPending();
      return;
    }

    const elapsed = performance.now() - this._lastDispatchTime;
    if (elapsed >= THROTTLE_INTERVAL_MS && this._throttleTimer === null) {
      this._flushPending();
      return;
    }

    if (this._throttleTimer === null) {
      const waitMs = Math.max(0, THROTTLE_INTERVAL_MS - elapsed);
      this._throttleTimer = window.setTimeout(() => {
        this._throttleTimer = null;
        this._flushPending();
      }, waitMs);
    }
  }

  async _flushPending() {
    if (!this._pendingArgs) {
      return;
    }
    const { requestBody, callbacks } = this._pendingArgs;
    this._pendingArgs = null;
    this._lastDispatchTime = performance.now();

    if (this._activeController !== null) {
      this._activeController.abort();
    }
    const controller = new AbortController();
    this._activeController = controller;

    const requestId = this._nextRequestId++;
    this._latestIssuedId = requestId;
    callbacks.onStart?.(requestId);

    try {
      const response = await fetch("/api/simulate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
        signal: controller.signal,
        cache: "no-store",
      });

      const payload = await response.json();

      // Ignore stale responses if a newer request was already issued
      if (requestId < this._latestIssuedId || requestId < this._latestAppliedId) {
        return;
      }

      if (!response.ok || !payload.ok) {
        const errorType = payload?.error?.type || "EngineError";
        const message = payload?.error?.message || `HTTP ${response.status}`;
        const err = new Error(message);
        err.errorType = errorType;
        err.isValidation = response.status === 400 || response.status === 404;
        this._latestAppliedId = requestId;
        callbacks.onError?.(err, requestId);
        return;
      }

      this._latestAppliedId = requestId;
      callbacks.onSuccess?.(payload, requestId);
    } catch (err) {
      if (err && err.name === "AbortError") {
        return;
      }
      if (requestId < this._latestIssuedId) {
        return;
      }
      callbacks.onError?.(err, requestId);
    }
  }
}
