import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { AuthError } from '@/lib/guard';

export const ADMIN_PIN_COOKIE='qfc_admin_pin';
import { ADMIN_PIN_UNLOCK_MS, createAdminPinUnlockToken, isAdminPinUnlockTokenValid, isValidAdminPin } from '@/lib/admin-pin-policy';
export { ADMIN_PIN_UNLOCK_MS };
export { canTenantSetAdminPin, isValidAdminPin } from '@/lib/admin-pin-policy';
async function ensure(){await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ClinicAdminPin" ("clinicId" TEXT PRIMARY KEY, "pinHash" TEXT NOT NULL, "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW())`);}
export async function getAdminPinHash(clinicId:string){await ensure();const rows=await db.$queryRawUnsafe<Array<{pinHash:string}>>(`SELECT "pinHash" FROM "ClinicAdminPin" WHERE "clinicId"=$1`,clinicId);return rows[0]?.pinHash??null;}
export async function setAdminPin(clinicId:string,pin:string){if(!isValidAdminPin(pin))throw new AuthError('Admin PIN must be 4-6 digits',400);await ensure();const hash=await bcrypt.hash(pin,10);await db.$executeRawUnsafe(`INSERT INTO "ClinicAdminPin" ("clinicId","pinHash") VALUES ($1,$2) ON CONFLICT ("clinicId") DO UPDATE SET "pinHash"=$2,"updatedAt"=NOW()`,clinicId,hash);return hash;}
function secret(){const s=process.env.AUTH_SECRET;if(!s&&process.env.NODE_ENV==='production')throw new AuthError('Doctor PIN is not configured',503);return s||'qfc-admin-pin-dev';}
export function adminPinCookie(clinicId:string,hash:string){return createAdminPinUnlockToken(clinicId,hash,secret());}
export async function isAdminPinUnlocked(req:NextRequest,clinicId:string){const hash=await getAdminPinHash(clinicId);if(!hash)return false;return isAdminPinUnlockTokenValid(req.cookies.get(ADMIN_PIN_COOKIE)?.value||'',clinicId,hash,secret());}
export async function requireAdminPin(req:NextRequest,clinicId:string){if(!(await isAdminPinUnlocked(req,clinicId)))throw new AuthError('Admin PIN required',403);}
export async function verifyAdminPin(clinicId:string,pin:string){const hash=await getAdminPinHash(clinicId);return Boolean(hash&&await bcrypt.compare(pin,hash));}

async function ensureCode(){await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ClinicAdminPinCode" ("clinicId" TEXT PRIMARY KEY, "codeHash" TEXT NOT NULL, "attempts" INTEGER NOT NULL DEFAULT 0, "expiresAt" TIMESTAMPTZ NOT NULL)`);}
export async function ensureAdminPinTables(){await ensure();await ensureCode();}
const codeHash=(clinicId:string,code:string)=>crypto.createHmac('sha256',secret()).update(`pin-code.${clinicId}.${code}`).digest('hex');
export async function createAdminPinCode(clinicId:string){await ensureCode();const code=String(crypto.randomInt(100000,1000000));await db.$executeRawUnsafe(`INSERT INTO "ClinicAdminPinCode" ("clinicId","codeHash","attempts","expiresAt") VALUES ($1,$2,0,NOW()+INTERVAL '10 minutes') ON CONFLICT ("clinicId") DO UPDATE SET "codeHash"=$2,"attempts"=0,"expiresAt"=NOW()+INTERVAL '10 minutes'`,clinicId,codeHash(clinicId,code));return code;}
export async function consumeAdminPinCode(clinicId:string,code:string){if(!/^\d{6}$/.test(code))return false;await ensureCode();const rows=await db.$queryRawUnsafe<Array<{n:number}>>(`UPDATE "ClinicAdminPinCode" SET "attempts"="attempts"+1 WHERE "clinicId"=$1 AND "attempts"<5 AND "expiresAt">NOW() RETURNING 1 AS n`,clinicId);if(!rows.length)return false;const rec=await db.$queryRawUnsafe<Array<{codeHash:string}>>(`SELECT "codeHash" FROM "ClinicAdminPinCode" WHERE "clinicId"=$1`,clinicId);const stored=rec[0]?.codeHash??'';const computed=codeHash(clinicId,code);const ok=stored.length===computed.length&&crypto.timingSafeEqual(Buffer.from(stored),Buffer.from(computed));if(ok)await db.$executeRawUnsafe(`DELETE FROM "ClinicAdminPinCode" WHERE "clinicId"=$1`,clinicId);return ok;}
