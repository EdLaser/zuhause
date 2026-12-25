import type { InvitationRepository } from "./repository.ts";

export const invitationUrl = (webUrl: string, token: string) => `${webUrl}/invite/${token}`;

/**
 * While there is no admin, every start prints a fresh link that makes someone one. Only people who
 * can read the server's logs see it, so no stranger can claim a new server.
 */
export async function inviteFirstAdmin(repo: InvitationRepository, webUrl: string) {
  if ((await repo.people()).some((p) => p.role === "admin")) return;
  await repo.withdrawAdmins();
  const { token } = await repo.create("Admin", "admin");
  console.info(
    `\nThere is no admin yet. Open this link to become one (works once, for 7 days):\n\n  ${invitationUrl(webUrl, token)}\n`,
  );
}
