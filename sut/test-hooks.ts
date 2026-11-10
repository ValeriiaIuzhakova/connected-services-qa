import type { AuthService } from './auth.ts';
import type { Connectivity, VehicleBehaviour, VehicleService } from './vehicle-service.ts';

/**
 * Test-only seeding endpoints, enabled with TEST_HOOKS=1.
 * Every call creates a brand-new user with brand-new vehicles, so parallel tests never share state.
 */

export interface SeedVehicleInput {
  nickname?: string;
  connectivity?: Connectivity;
  batteryPercent?: number;
  lastUpdatedAt?: string;
  behaviour?: VehicleBehaviour;
}

export interface SeedUserResponse {
  username: string;
  password: string;
  token: string;
  expiresAt: string;
  vehicles: Array<{ vin: string; nickname: string }>;
}

export class SeedValidationError extends Error {}

let userSequence = 0;
let vinSequence = 0;

/** Deterministic, valid 17-character VIN: "TSTV" + 13-digit counter. */
function nextVin(): string {
  vinSequence += 1;
  return `TSTV${String(vinSequence).padStart(13, '0')}`;
}

function parseBehaviour(raw: unknown): VehicleBehaviour {
  if (raw === undefined) return { mode: 'online' };
  if (typeof raw !== 'object' || raw === null) throw new SeedValidationError('behaviour must be an object');

  const b = raw as Record<string, unknown>;
  const optionalNumber = (key: string): number | undefined => {
    const value = b[key];
    if (value === undefined) return undefined;
    if (typeof value !== 'number' || value < 0) throw new SeedValidationError(`${key} must be a non-negative number`);
    return value;
  };

  switch (b['mode']) {
    case 'online': {
      const responseDelayMs = optionalNumber('responseDelayMs');
      const reportedBatteryPercent = optionalNumber('reportedBatteryPercent');
      return {
        mode: 'online',
        ...(responseDelayMs !== undefined && { responseDelayMs }),
        ...(reportedBatteryPercent !== undefined && { reportedBatteryPercent }),
      };
    }
    case 'offline': {
      const responseDelayMs = optionalNumber('responseDelayMs');
      return { mode: 'offline', ...(responseDelayMs !== undefined && { responseDelayMs }) };
    }
    case 'unresponsive':
      return { mode: 'unresponsive' };
    case 'flaky': {
      const failuresBeforeSuccess = optionalNumber('failuresBeforeSuccess');
      if (failuresBeforeSuccess === undefined) throw new SeedValidationError('flaky requires failuresBeforeSuccess');
      const responseDelayMs = optionalNumber('responseDelayMs');
      const reportedBatteryPercent = optionalNumber('reportedBatteryPercent');
      return {
        mode: 'flaky',
        failuresBeforeSuccess,
        ...(responseDelayMs !== undefined && { responseDelayMs }),
        ...(reportedBatteryPercent !== undefined && { reportedBatteryPercent }),
      };
    }
    default:
      throw new SeedValidationError('behaviour.mode must be one of online | offline | unresponsive | flaky');
  }
}

export function seedUser(auth: AuthService, vehicles: VehicleService, body: unknown): SeedUserResponse {
  const input = (body ?? {}) as { vehicles?: unknown };
  const vehicleInputs: SeedVehicleInput[] = Array.isArray(input.vehicles) ? input.vehicles : [{}];
  // Validate everything before creating anything, so a bad request leaves no half-seeded user behind.
  const behaviours = vehicleInputs.map((v) => parseBehaviour(v.behaviour));

  userSequence += 1;
  const userId = `user-${userSequence}`;
  const password = `pw-${userSequence}`;
  const user = auth.createUser(userId, userId, password);

  const seeded = vehicleInputs.map((v, index) => {
    const vin = nextVin();
    const nickname = v.nickname ?? `Test vehicle ${index + 1}`;
    vehicles.addVehicle({
      vin,
      ownerId: user.id,
      nickname,
      connectivity: v.connectivity ?? 'ONLINE',
      batteryPercent: v.batteryPercent ?? 80,
      lastUpdatedAt: v.lastUpdatedAt ?? new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      behaviour: behaviours[index] ?? { mode: 'online' },
    });
    return { vin, nickname };
  });

  const { token, expiresAt } = auth.issueToken(user);
  return { username: user.username, password, token, expiresAt, vehicles: seeded };
}
