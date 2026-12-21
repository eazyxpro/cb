import { clerkClient } from "@clerk/express";
import type { Request } from "express";
import { getAuth } from "@clerk/express";

const PERMANENT_ADMIN_EMAILS = [
  "eazyxpro@gmail.com",
  "richforeverglobal@gmail.com",
  "karabojosephmaledu@gmail.com",
  "90371maledu@gmail.com",
  "k4yddu@gmail.com",
  "coynbooster@gmail.com",
];

export function getSignedInUserId(request: Request): string | null {
  return getAuth(request).userId ?? null;
}

export async function isCBAdmin(userId: string): Promise<boolean> {
  const user = await clerkClient.users.getUser(userId);
  const role = user.privateMetadata.role;
  if (role === "admin" || role === "super_admin") return true;

  return user.emailAddresses.some(
    (email) =>
      email.verification?.status === "verified" &&
      PERMANENT_ADMIN_EMAILS.includes(email.emailAddress.toLowerCase()),
  );
}
