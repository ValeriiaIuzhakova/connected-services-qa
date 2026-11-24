
export interface TestUserResponse {
  username: string;
  password: string;
  token: string;
  expiresAt: unknown;
  vehicles: {
    vin: string;
    nickname: string;
  }[];
}
