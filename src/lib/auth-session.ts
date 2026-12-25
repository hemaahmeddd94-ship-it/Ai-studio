import { headers } from "next/headers";
import { connection } from "next/server";
import { getAuth } from "@/lib/auth";

export async function getCurrentUser() {
  await connection();
  const session = await getAuth().api.getSession({
    headers: await headers(),
  });

  return session?.user ?? null;
}
