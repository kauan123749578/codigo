import type { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const MIN_PASSWORD = 12;

/**
 * Garante as contas da equipe a partir das variáveis de ambiente:
 *   OWNER_EMAIL / OWNER_PASSWORD -> dono
 *   ADMIN_EMAIL / ADMIN_PASSWORD -> admin (sócio)
 * Conta existente só muda de cargo se a senha da variável conferir com a da conta,
 * para ninguém virar admin só por se cadastrar antes com o mesmo e-mail.
 * Senhas nunca são logadas nem sobrescritas.
 */
export async function ensureStaff(prisma: PrismaClient) {
  const accounts = [
    { role: "owner", label: "OWNER", name: "Dono ZayonOTP", email: process.env.OWNER_EMAIL, password: process.env.OWNER_PASSWORD },
    { role: "admin", label: "ADMIN", name: "Admin ZayonOTP", email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD },
  ];
  const ownerEmail = process.env.OWNER_EMAIL?.trim().toLowerCase();

  for (const acc of accounts) {
    const email = acc.email?.trim().toLowerCase();
    if (!email) continue;
    if (acc.role === "admin" && email === ownerEmail) {
      console.warn("[staff] ADMIN_EMAIL igual ao OWNER_EMAIL — use uma conta diferente para o sócio.");
      continue;
    }
    if (!acc.password || acc.password.length < MIN_PASSWORD) {
      console.warn(`[staff] ${acc.label}_PASSWORD ausente ou com menos de ${MIN_PASSWORD} caracteres — conta ${acc.label} ignorada.`);
      continue;
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      await prisma.user.create({
        data: {
          email,
          name: acc.name,
          passwordHash: await bcrypt.hash(acc.password, 12),
          role: acc.role,
          level: 10,
          wallet: { create: { balance: 0 } },
        },
      });
      console.log(`[staff] conta ${acc.label} criada`);
      continue;
    }

    if (user.role === acc.role) continue;
    if (user.role === "owner") {
      console.warn(`[staff] ${acc.label}_EMAIL pertence ao dono — cargo não alterado.`);
      continue;
    }
    if (!(await bcrypt.compare(acc.password, user.passwordHash))) {
      console.warn(`[staff] ${acc.label}: a conta já existe e a senha não confere com ${acc.label}_PASSWORD — cargo não alterado.`);
      continue;
    }
    await prisma.user.update({ where: { id: user.id }, data: { role: acc.role } });
    console.log(`[staff] conta ${acc.label} promovida`);
  }
}
