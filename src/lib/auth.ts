import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { prisma } from "./prisma";

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Senha", type: "password" },
      },
      async authorize(credentials) {
        const email = String(credentials?.email || "")
          .toLowerCase()
          .trim();
        const password = String(credentials?.password || "");
        if (!email || !password) return null;

        const user = await prisma.user.findUnique({ where: { email } });
        if (!user) return null;

        const ok = await bcrypt.compare(password, user.passwordHash);
        if (!ok) return null;

        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          level: user.level,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (trigger === "update" && typeof session?.name === "string") {
        token.name = session.name.slice(0, 60);
      }
      if (user) {
        token.id = user.id;
        token.role = (user as { role?: string }).role || "user";
        token.level = (user as { level?: number }).level || 0;
        token.roleAt = Date.now();
      } else if (token.id && Date.now() - ((token.roleAt as number) || 0) > 60_000) {
        try {
          const fresh = await prisma.user.findUnique({ where: { id: token.id as string }, select: { role: true } });
          if (fresh) token.role = fresh.role;
          token.roleAt = Date.now();
        } catch {}
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = token.id as string;
        session.user.role = (token.role as string) || "user";
        session.user.level = (token.level as number) || 0;
      }
      return session;
    },
  },
});
