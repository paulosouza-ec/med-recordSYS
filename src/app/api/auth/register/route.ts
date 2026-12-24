import { NextResponse } from "next/server";
import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb, users } from "@/db";
import { hashPassword, setSessionCookie } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";

const registerSchema = z.object({
  email: z.string().email("E-mail inválido"),
  password: z.string().min(8, "A senha deve ter pelo menos 8 caracteres"),
  name: z.string().trim().min(2, "Informe seu nome").max(120),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { email, password, name } = registerSchema.parse(body);
    const normalizedEmail = email.trim().toLowerCase();

    const db = getDb();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.email, normalizedEmail))
      .limit(1);

    if (existing[0]) {
      return NextResponse.json(
        { error: "Já existe uma conta cadastrada com este e-mail." },
        { status: 409 }
      );
    }

    const passwordHash = await hashPassword(password);
    const inserted = await db
      .insert(users)
      .values({
        email: normalizedEmail,
        name,
        passwordHash,
      })
      .returning();

    const sessionUser = {
      userId: inserted[0].id,
      email: inserted[0].email,
      name: inserted[0].name,
    };
    await setSessionCookie(sessionUser);

    return NextResponse.json({ user: sessionUser }, { status: 201 });
  } catch (error) {
    return handleApiError(error);
  }
}
