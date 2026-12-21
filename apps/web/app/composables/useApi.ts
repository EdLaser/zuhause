import type { CreateProject, Project, UpdateProject } from "@zuhause/core";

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
  };
}
