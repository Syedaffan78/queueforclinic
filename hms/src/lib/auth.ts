import NextAuth from 'next-auth';
import Credentials from 'next-auth/providers/credentials';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import type { UserRole } from '@prisma/client';
import { db } from '@/lib/db';
import { checkSharedRateLimit, getClientIp } from '@/lib/rate-limit';

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
});

export interface SessionUser {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  clinicId: string | null;
  clinicSlug: string | null;
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  trustHost: true,
  session: { strategy: 'jwt', maxAge: 12 * 3600 },
  pages: { signIn: '/login' },
  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      async authorize(raw, req) {
        const parsed = loginSchema.safeParse(raw);
        if (!parsed.success) return null;

        const email = parsed.data.email.toLowerCase().trim();
        const ip = req?.headers ? getClientIp(req.headers) : 'local';
        const [rl, user] = await Promise.all([
          checkSharedRateLimit(`login:${email}:${ip}`, 8, 15 * 60_000),
          db.user.findUnique({
            where: { email },
            include: { clinic: { select: { id: true, slug: true } } },
          }),
        ]);
        if (!rl.ok) return null;

        if (!user || !user.isActive) return null;
        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          clinicId: user.clinicId,
          clinicSlug: user.clinic?.slug ?? null,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        const u = user as unknown as SessionUser;
        token.userId = u.id;
        token.role = u.role;
        token.clinicId = u.clinicId;
        token.clinicSlug = u.clinicSlug;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        (session.user as unknown as SessionUser).id = String(token.userId ?? '');
        (session.user as unknown as SessionUser).role = token.role as UserRole;
        (session.user as unknown as SessionUser).clinicId = (token.clinicId as string | null) ?? null;
        (session.user as unknown as SessionUser).clinicSlug = (token.clinicSlug as string | null) ?? null;
      }
      return session;
    },
  },
});
