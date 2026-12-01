export interface VehicleSummary {
  vin: string;
  nickname: string;
}

export interface VehiclesResponse {
  vehicles: VehicleSummary[];
}
