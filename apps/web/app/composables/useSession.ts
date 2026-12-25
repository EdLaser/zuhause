/** Personal data of whoever was here before must not show up for the next person. */
async function forget() {
  clearNuxtState(["catalog", "catalog-loaded", "palettes", "palettes-loaded"]);
  await clearOfflineData();
}

/** Who is signed in. Asked once when the app starts; the session itself is a cookie. */
export function useSession() {
  const api = useApi();
  const user = useState<Account | undefined>("user", () => undefined);
  const known = useState("user-known", () => false);

  /** Throws when the server cannot be reached. */
  async function load(force = false) {
    if (known.value && !force) return;
    user.value = (await api.getSession())?.user;
    // Signed out elsewhere or expired.
    if (!user.value) await forget();
    known.value = true;
  }

  async function register(
    input: { name: string; email: string; password: string },
    invitation: string,
  ) {
    await api.register(input, invitation);
    await forget();
    await load(true);
  }
  async function signIn(input: { email: string; password: string }) {
    await api.signIn(input);
    await forget();
    await load(true);
  }
  async function signOut() {
    await api.signOut();
    await forget();
    user.value = undefined;
  }
  async function deleteAccount(password: string) {
    await api.deleteAccount(password);
    await forget();
    user.value = undefined;
  }

  return { user, load, register, signIn, signOut, deleteAccount };
}
