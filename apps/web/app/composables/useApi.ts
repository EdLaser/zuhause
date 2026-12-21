import type {
  CatalogItem,
  CreateCatalogItem,
  CreateProject,
  ImportedProduct,
  Project,
  UpdateCatalogItem,
  UpdateProject,
} from "@zuhause/core";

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
  };
}
