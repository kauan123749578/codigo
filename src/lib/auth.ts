import NextAuth, { CredentialsSignin } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { createHash } from "crypto";
import { prisma } from "./prisma";
import { clientIp, hit, isLimited, reset } from "./rate-limit";
import { reportFailedLogin, reportStaffLogin } from "./security-alerts";

const LOGIN_WINDOW_MS = 15 * 60_000;
const MAX_FAILS_PER_EMAIL = 5;
const MAX_FAILS_PER_IP = 20;
// Hash fixo para comparar quando o e-mail não existe: mesmo tempo de resposta, sem revelar contas
const DUMMY_HASH = bcrypt.hashSync("zayonotp-dummy-password", 10);

class RateLimited extends CredentialsSignin {
  code = "rate_limited";
}

/** Impressão do hash da senha: muda quando a senha muda e derruba sessões antigas. */
function pwdStamp(passwordHash: string) {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  secret: process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET,
  session: { strategy: "jwt", maxAge: 7 * 24 * 60 * 60 },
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
      async authorize(credentials, request) {
        const email = String(credentials?.email || "")
          .toLowerCase()
          .trim()
          .slice(0, 254);
        const password = String(credentials?.password || "").slice(0, 200);
        if (!email || !password) return null;

        const ip = clientIp(request);
        const userAgent = request.headers.get("user-agent") || "";
        const ipKey = `login:ip:${ip}`;
        const emailKey = `login:email:${email}`;
        if (isLimited(ipKey, MAX_FAILS_PER_IP) || isLimited(emailKey, MAX_FAILS_PER_EMAIL)) {
          void reportFailedLogin({ ip, email, userAgent });
          throw new RateLimited();
        }

        const user = await prisma.user.findUnique({ where: { email } });
        const ok = await bcrypt.compare(password, user?.passwordHash || DUMMY_HASH);
        if (!user || !ok) {
          hit(ipKey, MAX_FAILS_PER_IP, LOGIN_WINDOW_MS);
          hit(emailKey, MAX_FAILS_PER_EMAIL, LOGIN_WINDOW_MS);
          void reportFailedLogin({ ip, email, userAgent, targetRole: user?.role });
          return null;
        }

        reset(emailKey);
        void reportStaffLogin({ userId: user.id, email: user.email, role: user.role, ip, userAgent });
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          role: user.role,
          level: user.level,
          pwd: pwdStamp(user.passwordHash),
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
        token.pwd = (user as { pwd?: string }).pwd;
        token.roleAt = Date.now();
      } else if (token.id && Date.now() - ((token.roleAt as number) || 0) > 60_000) {
        try {
          const fresh = await prisma.user.findUnique({
            where: { id: token.id as string },
            select: { role: true, passwordHash: true },
          });
          // conta apagada ou senha trocada: encerra a sessão
          if (!fresh || (token.pwd && token.pwd !== pwdStamp(fresh.passwordHash))) return null;
          token.role = fresh.role;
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
