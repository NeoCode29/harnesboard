import { clearSessionCookie } from "@/lib/auth/session";
import { ok } from "@/lib/http";

export async function POST() {
  const response = ok({ loggedOut: true });
  clearSessionCookie(response);
  return response;
}
