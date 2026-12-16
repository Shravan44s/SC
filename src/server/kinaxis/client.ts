import "server-only";
import { transportFromEnv } from "./transports";
import { rowSchemas, type AuditEntry, type KinaxisTransport, type Operation, type RowOf } from "./types";

/**
 * The only way this platform reaches Kinaxis. It fetches and nothing else: there is no method that
 * takes SQL, a URL or a verb, and none that sends data.
 */
export class KinaxisReadOnlyClient {
  readonly #transport: KinaxisTransport;
  readonly #audit: (entry: AuditEntry) => void;

  constructor(audit: (entry: AuditEntry) => void, transport: KinaxisTransport = transportFromEnv()) {
    this.#transport = transport;
    this.#audit = audit;
    Object.freeze(this);
  }
  get mode() { return this.#transport.name; }

  getDemandPlan() { return this.#fetch("demandPlan"); }
  getProductionPlan() { return this.#fetch("productionPlan"); }
  getConsumptionPlan() { return this.#fetch("consumptionPlan"); }
  getSafetyStockTargets() { return this.#fetch("safetyStockTargets"); }
  getSupplyPlan() { return this.#fetch("supplyPlan"); }
  getSyncHealth() { return this.#fetch("syncHealth"); }

  async #fetch<O extends Operation>(operation: O): Promise<RowOf<O>[]> {
    const at = new Date(), start = performance.now();
    const log = (rows: number, error: string | null) =>
      this.#audit({ at, operation, transport: this.#transport.name, rows, durationMs: Math.round(performance.now() - start), ok: !error, error });
    try {
      const parsed = rowSchemas[operation].array().parse(await this.#transport.read(operation)) as RowOf<O>[];
      log(parsed.length, null);
      return parsed;
    } catch (e) {
      log(0, e instanceof Error ? e.message.slice(0, 300) : "Unknown error");
      throw e;
    }
  }
}
