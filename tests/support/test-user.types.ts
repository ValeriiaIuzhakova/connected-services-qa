import type { VehicleSummary } from './vehicle.types.ts';

export interface TestUserResponse {
  username: string;
  password: string;
  token: string;
  expiresAt: unknown;
  vehicles: VehicleSummary[];
}
