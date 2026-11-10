import { randomUUID } from 'node:crypto';

export type Connectivity = 'ONLINE' | 'OFFLINE';

/**
 * How a simulated vehicle reacts to a refresh request.
 * - online:       answers after `responseDelayMs` (default 300 ms). A large delay simulates a slow vehicle.
 * - offline:      answers that it cannot be reached -> refresh FAILED.
 * - unresponsive: never answers -> refresh TIMED_OUT once the server deadline passes.
 * - flaky:        the vehicle service rejects the first N refresh requests (HTTP 503), then behaves like `online`.
 */
export type VehicleBehaviour =
  | { mode: 'online'; responseDelayMs?: number; reportedBatteryPercent?: number }
  | { mode: 'offline'; responseDelayMs?: number }
  | { mode: 'unresponsive' }
  | { mode: 'flaky'; failuresBeforeSuccess: number; responseDelayMs?: number; reportedBatteryPercent?: number };

export interface Vehicle {
  vin: string;
  ownerId: string;
  nickname: string;
  connectivity: Connectivity;
  batteryPercent: number;
  lastUpdatedAt: string;
  behaviour: VehicleBehaviour;
}

export type RefreshState = 'PENDING' | 'COMPLETED' | 'FAILED' | 'TIMED_OUT';

export interface RefreshRequest {
  refreshId: string;
  vin: string;
  state: RefreshState;
  failureReason?: 'VEHICLE_OFFLINE';
  createdAt: string;
  completedAt?: string;
}

export class VehicleServiceUnavailableError extends Error {}

const DEFAULT_RESPONSE_DELAY_MS = 300;

export class VehicleService {
  private readonly vehicles = new Map<string, Vehicle>();
  private readonly refreshes = new Map<string, RefreshRequest>();
  private readonly rejectedRefreshCounts = new Map<string, number>();
  private readonly refreshTimeoutMs: number;

  constructor(refreshTimeoutMs: number) {
    this.refreshTimeoutMs = refreshTimeoutMs;
  }

  addVehicle(vehicle: Vehicle): void {
    this.vehicles.set(vehicle.vin, { ...vehicle });
  }

  getVehicle(vin: string): Vehicle | undefined {
    const vehicle = this.vehicles.get(vin);
    return vehicle ? { ...vehicle } : undefined;
  }

  listByOwner(ownerId: string): Vehicle[] {
    return [...this.vehicles.values()].filter((v) => v.ownerId === ownerId).map((v) => ({ ...v }));
  }

  getRefresh(refreshId: string): RefreshRequest | undefined {
    const refresh = this.refreshes.get(refreshId);
    return refresh ? { ...refresh } : undefined;
  }

  /** Starts an asynchronous refresh. Throws VehicleServiceUnavailableError when the service rejects it. */
  requestRefresh(vin: string): RefreshRequest {
    const vehicle = this.vehicles.get(vin);
    if (!vehicle) throw new Error(`Unknown vehicle ${vin}`);

    const behaviour = vehicle.behaviour;
    if (behaviour.mode === 'flaky') {
      const rejected = this.rejectedRefreshCounts.get(vin) ?? 0;
      if (rejected < behaviour.failuresBeforeSuccess) {
        this.rejectedRefreshCounts.set(vin, rejected + 1);
        throw new VehicleServiceUnavailableError('Vehicle service unavailable');
      }
    }

    const refresh: RefreshRequest = {
      refreshId: randomUUID(),
      vin,
      state: 'PENDING',
      createdAt: new Date().toISOString(),
    };
    this.refreshes.set(refresh.refreshId, refresh);

    const deadline = setTimeout(() => {
      if (refresh.state !== 'PENDING') return;
      refresh.state = 'TIMED_OUT';
      refresh.completedAt = new Date().toISOString();
    }, this.refreshTimeoutMs);

    if (behaviour.mode !== 'unresponsive') {
      const delay = behaviour.responseDelayMs ?? DEFAULT_RESPONSE_DELAY_MS;
      setTimeout(() => {
        if (refresh.state !== 'PENDING') return;
        clearTimeout(deadline);
        this.applyVehicleResponse(vehicle, refresh);
      }, delay);
    }

    return { ...refresh };
  }

  private applyVehicleResponse(vehicle: Vehicle, refresh: RefreshRequest): void {
    const now = new Date().toISOString();
    const behaviour = vehicle.behaviour;

    switch (behaviour.mode) {
      case 'offline':
        vehicle.connectivity = 'OFFLINE';
        refresh.state = 'FAILED';
        refresh.failureReason = 'VEHICLE_OFFLINE';
        break;
      case 'online':
      case 'flaky':
        vehicle.connectivity = 'ONLINE';
        vehicle.lastUpdatedAt = now;
        if (behaviour.reportedBatteryPercent !== undefined) {
          vehicle.batteryPercent = behaviour.reportedBatteryPercent;
        }
        refresh.state = 'COMPLETED';
        break;
      case 'unresponsive':
        return;
    }
    refresh.completedAt = now;
  }
}
