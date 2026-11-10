import { randomBytes } from 'node:crypto';

export interface User {
  id: string;
  username: string;
  /** Plain text on purpose: this is a fake identity provider for a test target, not real auth. */
  password: string;
}

interface Session {
  token: string;
  userId: string;
  expiresAt: number;
}

export type AuthResult =
  | { ok: true; user: User }
  | { ok: false; reason: 'UNAUTHENTICATED' | 'TOKEN_EXPIRED' };

export interface IssuedToken {
  token: string;
  expiresAt: string;
}

export class AuthService {
  private readonly usersByName = new Map<string, User>();
  private readonly usersById = new Map<string, User>();
  private readonly sessions = new Map<string, Session>();
  private readonly tokenTtlMs: number;

  constructor(tokenTtlMs: number) {
    this.tokenTtlMs = tokenTtlMs;
  }

  createUser(id: string, username: string, password: string): User {
    const user: User = { id, username, password };
    this.usersByName.set(username, user);
    this.usersById.set(id, user);
    return user;
  }

  login(username: string, password: string): IssuedToken | undefined {
    const user = this.usersByName.get(username);
    if (!user || user.password !== password) return undefined;
    return this.issueToken(user);
  }

  issueToken(user: User): IssuedToken {
    const session: Session = {
      token: randomBytes(24).toString('hex'),
      userId: user.id,
      expiresAt: Date.now() + this.tokenTtlMs,
    };
    this.sessions.set(session.token, session);
    return { token: session.token, expiresAt: new Date(session.expiresAt).toISOString() };
  }

  authenticate(authorizationHeader: string | undefined): AuthResult {
    const match = /^Bearer (\S+)$/.exec(authorizationHeader ?? '');
    const session = match?.[1] ? this.sessions.get(match[1]) : undefined;
    if (!session) return { ok: false, reason: 'UNAUTHENTICATED' };
    if (session.expiresAt <= Date.now()) return { ok: false, reason: 'TOKEN_EXPIRED' };

    const user = this.usersById.get(session.userId);
    if (!user) return { ok: false, reason: 'UNAUTHENTICATED' };
    return { ok: true, user };
  }

  /** Test hook: makes a token expire immediately, so tests never have to wait for a real expiry. */
  expireToken(token: string): boolean {
    const session = this.sessions.get(token);
    if (!session) return false;
    session.expiresAt = Date.now() - 1;
    return true;
  }
}
