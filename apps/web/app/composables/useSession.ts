/** Personal data of whoever was here before must not show up for the next person. */
const forget = () => clearNuxtState(["catalog", "catalog-loaded"]);

/** Who is signed in. Asked once when the app starts; the session itself is a cookie. */
export function useSession() {
  const api = useApi();
  const user = useState<Account | undefined>("user", () => undefined);
  const known = useState("user-known", () => false);

  /** Throws when the server cannot be reached. */
  async function load(force = false) {
    if (known.value && !force) return;
    user.value = (await api.getSession())?.user;
    known.value = true;
  }

  async function register(input: { name: string; email: string; password: string }) {
    await api.register(input);
    forget();
    await load(true);
  }
  async function signIn(input: { email: string; password: string }) {
    await api.signIn(input);
    forget();
    await load(true);
  }
  async function signOut() {
    await api.signOut();
    forget();
    user.value = undefined;
  }
  async function deleteAccount(password: string) {
    await api.deleteAccount(password);
    forget();
    user.value = undefined;
  }

  return { user, load, register, signIn, signOut, deleteAccount };
}
