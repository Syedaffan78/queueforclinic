import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import type { NextRequest } from 'next/server';
import { db } from '@/lib/db';
import { AuthError } from '@/lib/guard';

export const ADMIN_PIN_COOKIE='qfc_admin_pin';
export const isValidAdminPin=(pin:string)=>/^\d{4,6}$/.test(pin);
async function ensure(){await db.$executeRawUnsafe(`CREATE TABLE IF NOT EXISTS "ClinicAdminPin" ("clinicId" TEXT PRIMARY KEY, "pinHash" TEXT NOT NULL, "updatedAt" TIMESTAMPTZ NOT NULL DEFAULT NOW())`);}
export async function getAdminPinHash(clinicId:string){await ensure();const rows=await db.$queryRawUnsafe<Array<{pinHash:string}>>(`SELECT "pinHash" FROM "ClinicAdminPin" WHERE "clinicId"=$1`,clinicId);return rows[0]?.pinHash??null;}
export async function setAdminPin(clinicId:string,pin:string){if(!isValidAdminPin(pin))throw new AuthError('Admin PIN must be 4-6 digits',400);await ensure();const hash=await bcrypt.hash(pin,10);await db.$executeRawUnsafe(`INSERT INTO "ClinicAdminPin" ("clinicId","pinHash") VALUES ($1,$2) ON CONFLICT ("clinicId") DO UPDATE SET "pinHash"=$2,"updatedAt"=NOW()`,clinicId,hash);return hash;}
function sign(clinicId:string,exp:number,hash:string){return crypto.createHmac('sha256',process.env.AUTH_SECRET||'qfc-admin-pin').update(`${clinicId}.${exp}.${hash}`).digest('hex');}
export function adminPinCookie(clinicId:string,hash:string){const exp=Date.now()+8*3600_000;return `${exp}.${sign(clinicId,exp,hash)}`;}
export async function isAdminPinUnlocked(req:NextRequest,clinicId:string){const hash=await getAdminPinHash(clinicId);if(!hash)return false;const raw=req.cookies.get(ADMIN_PIN_COOKIE)?.value||'';const [exp,sig]=raw.split('.');return Number(exp)>Date.now()&&sig===sign(clinicId,Number(exp),hash);}
export async function requireAdminPin(req:NextRequest,clinicId:string){if(!(await isAdminPinUnlocked(req,clinicId)))throw new AuthError('Admin PIN required',403);}
export async function verifyAdminPin(clinicId:string,pin:string){const hash=await getAdminPinHash(clinicId);return Boolean(hash&&await bcrypt.compare(pin,hash));}
