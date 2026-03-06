import { v4 as uuidv4 } from 'uuid';
import { getDb } from './connection';
import { AuthenticatedUser, UserRole } from '../../shared/types';

interface UserRecord {
  id: string;
  external_id: string;
  email: string;
  role: UserRole;
}

export async function getOrCreateUser(
  externalId: string,
  email?: string,
): Promise<AuthenticatedUser> {
  const db = getDb();

  const existing = await db<UserRecord>('users').where({ external_id: externalId }).first();

  if (existing) {
    return {
      id: existing.id,
      externalId: existing.external_id,
      email: existing.email,
      role: existing.role,
    };
  }

  const id = uuidv4();
  const [user] = await db<UserRecord>('users')
    .insert({
      id,
      external_id: externalId,
      email: email || `${externalId}@unknown.com`,
      role: UserRole.USER,
    } as UserRecord)
    .onConflict('external_id')
    .merge(['email'] as (keyof UserRecord)[])
    .returning('*');

  return {
    id: user.id,
    externalId: user.external_id,
    email: user.email,
    role: user.role,
  };
}
