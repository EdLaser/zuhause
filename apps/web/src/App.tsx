import type { Project } from "@zuhause/core";
import { useEffect, useState, type FormEvent } from "react";
import { api } from "./api.ts";

export function App() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [error, setError] = useState<string>();
  const [name, setName] = useState("");

  useEffect(() => {
    api.listProjects().then(setProjects, (e: Error) => setError(e.message));
  }, []);

  async function create(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) return;
    try {
      const project = await api.createProject({ name: name.trim() });
      setProjects((list) => [project, ...list]);
      setName("");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <main className="page">
      <h1>zuhause</h1>
      <p className="lead">Plan the furniture and layout of your home.</p>

      <form onSubmit={create} className="create">
        <label htmlFor="project-name">New project</label>
        <input
          id="project-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Flat in Leipzig"
        />
        <button type="submit">Create</button>
      </form>

      {error && <p role="alert">{error}</p>}

      <ul className="projects">
        {projects.map((p) => (
          <li key={p.id}>
            <strong>{p.name}</strong>
            <span>
              {p.plan.rooms.length} rooms · {p.plan.furniture.length} pieces
            </span>
          </li>
        ))}
      </ul>
    </main>
  );
}
