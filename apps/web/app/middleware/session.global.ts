/** Everything but signing in, invitations and shared projects needs an account. */
export default defineNuxtRouteMiddleware(async (to) => {
  const { user, load } = useSession();
  try {
    await load();
  } catch {
    // Server not reachable: the page itself says what could not be loaded.
    return;
  }
  if (to.path === "/login") return user.value ? navigateTo(nextPath(to.query.next)) : undefined;
  if (user.value || /^\/(shared|invite)\//.test(to.path)) return;
  return navigateTo({ path: "/login", query: to.path === "/" ? {} : { next: to.fullPath } });
});
