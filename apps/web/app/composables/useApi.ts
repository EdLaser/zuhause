import type {
  CatalogItem,
  CreateCatalogItem,
  CreateProject,
  ImportedProduct,
  Project,
  ShareRole,
  Sharing,
  UpdateCatalogItem,
  UpdateProject,
} from "@zuhause/core";

/** The signed-in person. */
export interface Account {
  id: string;
  name: string;
  email: string;
}

/** HTTP status of a failed request; undefined when the server could not be reached. */
export const errorStatus = (error: unknown) =>
  (error as { response?: { status?: number } } | undefined)?.response?.status;

/** Typed client for the zuhause API. */
export function useApi() {
  const { apiBase } = useRuntimeConfig().public;
  const api = $fetch.create({ baseURL: apiBase });

  return {
    listProjects: () => api<Project[]>("/projects"),
    getProject: (id: string) => api<Project>(`/projects/${id}`),
    createProject: (body: CreateProject) => api<Project>("/projects", { method: "POST", body }),
    updateProject: (id: string, body: UpdateProject) =>
      api<Project>(`/projects/${id}`, { method: "PATCH", body }),
    deleteProject: (id: string) => api(`/projects/${id}`, { method: "DELETE" }),
    importProduct: (url: string) =>
      api<ImportedProduct>("/imports", { method: "POST", body: { url } }),
    listCatalog: () => api<CatalogItem[]>("/catalog"),
    addToCatalog: (body: CreateCatalogItem) =>
      api<CatalogItem>("/catalog", { method: "POST", body }),
    updateCatalogItem: (id: string, body: UpdateCatalogItem) =>
      api<CatalogItem>(`/catalog/${id}`, { method: "PATCH", body }),
    removeFromCatalog: (id: string) => api(`/catalog/${id}`, { method: "DELETE" }),
    /** Uploads a prepared floor plan image (PNG, JPEG or WebP) as the raw request body. */
    uploadPlanImage: (projectId: string, image: Blob) =>
      api<{ id: string }>(`/projects/${projectId}/images`, {
        method: "POST",
        body: image,
        headers: { "content-type": image.type },
      }),
    getPlanImage: (projectId: string, imageId: string) =>
      api<Blob>(`/projects/${projectId}/images/${imageId}`, { responseType: "blob" }),

    // --- sharing ---
    getSharing: (id: string) => api<Sharing>(`/projects/${id}/sharing`),
    setShareLink: (id: string, role: ShareRole, active: boolean) =>
      api<Sharing>(`/projects/${id}/sharing/link`, { method: "PUT", body: { role, active } }),
    /** Takes someone out of a project; "me" leaves it. */
    removeMember: (id: string, userId: string) =>
      api(`/projects/${id}/members/${userId}`, { method: "DELETE" }),
    /** A project by the secret part of its share link; needs no account. */
    getShared: (token: string) => api<Project>(`/shared/${token}`),
    getSharedImage: (token: string, imageId: string) =>
      api<Blob>(`/shared/${token}/images/${imageId}`, { responseType: "blob" }),
    /** Accepts a link to plan together. */
    joinShared: (token: string) => api<{ id: string }>(`/shared/${token}/join`, { method: "POST" }),

    // --- account (served by Better Auth) ---
    getSession: () => api<{ user: Account } | null>("/auth/get-session"),
    register: (body: { name: string; email: string; password: string }) =>
      api("/auth/sign-up/email", { method: "POST", body }),
    signIn: (body: { email: string; password: string }) =>
      api("/auth/sign-in/email", { method: "POST", body }),
    signOut: () => api("/auth/sign-out", { method: "POST", body: {} }),
    changePassword: (body: { currentPassword: string; newPassword: string }) =>
      api("/auth/change-password", {
        method: "POST",
        body: { ...body, revokeOtherSessions: true },
      }),
    deleteAccount: (password: string) =>
      api("/auth/delete-user", { method: "POST", body: { password } }),
  };
}
