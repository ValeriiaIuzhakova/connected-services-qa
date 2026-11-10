import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { AuthService, type User } from './auth.ts';
import { SeedValidationError, seedUser } from './test-hooks.ts';
import { VehicleService, VehicleServiceUnavailableError, type Vehicle } from './vehicle-service.ts';

const PORT = Number(process.env['PORT'] ?? 3000);
const REFRESH_TIMEOUT_MS = Number(process.env['REFRESH_TIMEOUT_MS'] ?? 10_000);
const TOKEN_TTL_MS = Number(process.env['TOKEN_TTL_MS'] ?? 30 * 60 * 1000);
const TEST_HOOKS = process.env['TEST_HOOKS'] === '1';

const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{11,17}$/;
const MAX_BODY_BYTES = 64 * 1024;

const auth = new AuthService(TOKEN_TTL_MS);
const vehicles = new VehicleService(REFRESH_TIMEOUT_MS);

// A demo account for manual exploration in the browser.
const demo = auth.createUser('demo', 'demo', 'demo-password');
vehicles.addVehicle({
  vin: 'DEMAVEH0000000001',
  ownerId: demo.id,
  nickname: 'Family car',
  connectivity: 'ONLINE',
  batteryPercent: 76,
  lastUpdatedAt: new Date(Date.now() - 20 * 60 * 1000).toISOString(),
  behaviour: { mode: 'online', responseDelayMs: 1500, reportedBatteryPercent: 74 },
});
vehicles.addVehicle({
  vin: 'DEMAVEH0000000002',
  ownerId: demo.id,
  nickname: 'Weekend car',
  connectivity: 'ONLINE',
  batteryPercent: 41,
  lastUpdatedAt: new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString(),
  behaviour: { mode: 'offline', responseDelayMs: 1500 },
});

const STATIC_FILES: Record<string, { file: string; type: string }> = {
  '/': { file: 'index.html', type: 'text/html; charset=utf-8' },
  '/app.js': { file: 'app.js', type: 'text/javascript; charset=utf-8' },
  '/styles.css': { file: 'styles.css', type: 'text/css; charset=utf-8' },
};

class HttpError extends Error {
  readonly status: number;
  readonly code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
}

function sendError(res: ServerResponse, error: HttpError): void {
  sendJson(res, error.status, { error: { code: error.code, message: error.message } });
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY_BYTES) throw new HttpError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large');
    chunks.push(chunk as Buffer);
  }
  if (size === 0) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'INVALID_JSON', 'Request body is not valid JSON');
  }
}

function toStatusDto(v: Vehicle) {
  return {
    vin: v.vin,
    nickname: v.nickname,
    connectivity: v.connectivity,
    batteryPercent: v.batteryPercent,
    lastUpdatedAt: v.lastUpdatedAt,
  };
}

function requireUser(req: IncomingMessage): User {
  const result = auth.authenticate(req.headers.authorization);
  if (result.ok) return result.user;
  if (result.reason === 'TOKEN_EXPIRED') throw new HttpError(401, 'TOKEN_EXPIRED', 'Your session has expired');
  throw new HttpError(401, 'UNAUTHENTICATED', 'Missing or invalid access token');
}

function requireOwnedVehicle(rawVin: string, user: User): Vehicle {
  let vin: string;
  try {
    vin = decodeURIComponent(rawVin);
  } catch {
    throw new HttpError(400, 'INVALID_VIN', 'VIN is not valid');
  }
  if (!VIN_PATTERN.test(vin)) throw new HttpError(400, 'INVALID_VIN', 'VIN is not valid');

  const vehicle = vehicles.getVehicle(vin);
  if (!vehicle) throw new HttpError(404, 'VEHICLE_NOT_FOUND', 'Vehicle not found');
  if (vehicle.ownerId !== user.id) throw new HttpError(403, 'FORBIDDEN', 'You do not have access to this vehicle');
  return vehicle;
}

async function route(req: IncomingMessage, res: ServerResponse, method: string, path: string): Promise<void> {
  const staticFile = STATIC_FILES[path];
  if (method === 'GET' && staticFile) {
    const content = await readFile(new URL(`./public/${staticFile.file}`, import.meta.url));
    res.writeHead(200, { 'Content-Type': staticFile.type });
    res.end(content);
    return;
  }

  if (path.startsWith('/__test/')) {
    if (!TEST_HOOKS) throw new HttpError(404, 'NOT_FOUND', 'Route not found');

    if (method === 'POST' && path === '/__test/users') {
      try {
        sendJson(res, 201, seedUser(auth, vehicles, await readJson(req)));
      } catch (error) {
        if (error instanceof SeedValidationError) throw new HttpError(400, 'INVALID_SEED', error.message);
        throw error;
      }
      return;
    }
    if (method === 'POST' && path === '/__test/sessions/expire') {
      const body = (await readJson(req)) as { token?: unknown } | undefined;
      if (typeof body?.token !== 'string' || !auth.expireToken(body.token)) {
        throw new HttpError(404, 'SESSION_NOT_FOUND', 'Unknown token');
      }
      res.writeHead(204).end();
      return;
    }
    throw new HttpError(404, 'NOT_FOUND', 'Route not found');
  }

  if (method === 'POST' && path === '/api/auth/login') {
    const body = (await readJson(req)) as { username?: unknown; password?: unknown } | undefined;
    if (typeof body?.username !== 'string' || typeof body.password !== 'string') {
      throw new HttpError(400, 'INVALID_REQUEST', 'username and password are required');
    }
    const issued = auth.login(body.username, body.password);
    if (!issued) throw new HttpError(401, 'INVALID_CREDENTIALS', 'Incorrect username or password');
    sendJson(res, 200, issued);
    return;
  }

  if (!path.startsWith('/api/')) throw new HttpError(404, 'NOT_FOUND', 'Route not found');

  const user = requireUser(req);

  if (method === 'GET' && path === '/api/vehicles') {
    sendJson(res, 200, { vehicles: vehicles.listByOwner(user.id).map((v) => ({ vin: v.vin, nickname: v.nickname })) });
    return;
  }

  const statusMatch = /^\/api\/vehicles\/([^/]+)\/status$/.exec(path);
  if (method === 'GET' && statusMatch?.[1]) {
    sendJson(res, 200, toStatusDto(requireOwnedVehicle(statusMatch[1], user)));
    return;
  }

  const refreshMatch = /^\/api\/vehicles\/([^/]+)\/refresh$/.exec(path);
  if (method === 'POST' && refreshMatch?.[1]) {
    const vehicle = requireOwnedVehicle(refreshMatch[1], user);
    try {
      sendJson(res, 202, vehicles.requestRefresh(vehicle.vin));
    } catch (error) {
      if (error instanceof VehicleServiceUnavailableError) {
        throw new HttpError(503, 'VEHICLE_SERVICE_UNAVAILABLE', 'Vehicle service is temporarily unavailable');
      }
      throw error;
    }
    return;
  }

  const refreshStatusMatch = /^\/api\/refresh\/([^/]+)$/.exec(path);
  if (method === 'GET' && refreshStatusMatch?.[1]) {
    const refresh = vehicles.getRefresh(refreshStatusMatch[1]);
    if (!refresh) throw new HttpError(404, 'REFRESH_NOT_FOUND', 'Refresh request not found');
    sendJson(res, 200, refresh);
    return;
  }

  throw new HttpError(404, 'NOT_FOUND', 'Route not found');
}

const server = createServer(async (req, res) => {
  const started = performance.now();
  const method = req.method ?? 'GET';
  const path = new URL(req.url ?? '/', 'http://localhost').pathname;
  res.on('finish', () => {
    console.log(`${method} ${path} ${res.statusCode} ${Math.round(performance.now() - started)}ms`);
  });

  try {
    await route(req, res, method, path);
  } catch (error) {
    if (error instanceof HttpError) {
      sendError(res, error);
    } else {
      console.error(error);
      sendError(res, new HttpError(500, 'INTERNAL_ERROR', 'Unexpected server error'));
    }
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(
    `Connected Services SUT on http://127.0.0.1:${PORT} ` +
      `(refresh timeout ${REFRESH_TIMEOUT_MS}ms, test hooks ${TEST_HOOKS ? 'ON' : 'OFF'})`,
  );
});
