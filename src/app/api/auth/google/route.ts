import { NextResponse } from "next/server";
import { z } from "zod";
import { setSessionCookie, upsertGoogleUser, verifyGoogleCredential } from "@/lib/auth";
import { handleApiError } from "@/lib/api-helpers";

const googleAuthSchema = z.object({
  credential: z.string().min(10, "Credencial Google inválida"),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { credential } = googleAuthSchema.parse(body);
    const googleUser = await verifyGoogleCredential(credential);
    const sessionUser = await upsertGoogleUser(googleUser);
    await setSessionCookie(sessionUser);

    return NextResponse.json({ user: sessionUser });
  } catch (error) {
    return handleApiError(error);
  }
}
