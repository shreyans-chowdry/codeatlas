export const API_URL = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
export type RepoStatus = "pending" | "ingesting" | "ready" | "failed";
export type RepoInfo = {
  repo_id: string; name: string; github_url: string; status: RepoStatus;
  file_count: number; error: string | null; created_at: string | null;
};
export type Health = {
  status: string; database: boolean; database_error: string | null;
  voyage_key_set: boolean; anthropic_key_set: boolean; github_token_set: boolean;
};
type FileNode = { id: string; path: string; language: string };
export type GraphData = {
  nodes: FileNode[];
  edges: { id: string; source: string; target: string; type: string }[];
};
export type Source = {
  file_id: string; path: string; start_line: number; end_line: number; symbol_name?: string | null;
};
export type ChatMessage = {
  role: "user" | "assistant"; content: string; sources?: Source[]; error?: string;
};

async function request(path: string, init?: RequestInit) {
  const response = await fetch(API_URL + path, init);
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.detail || "Request failed (" + response.status + ")");
  }
  return response;
}
async function read<T>(path: string, init?: RequestInit): Promise<T> {
  return (await request(path, init)).json();
}
function post(data: object) {
  return { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) };
}
const repo = (id: string) => "/repos/" + encodeURIComponent(id);
export const api = {
  health: () => read<Health>("/health"),
  listRepos: () => read<RepoInfo[]>("/repos/"),
  createRepo: (github_url: string, force: boolean) =>
    read<Pick<RepoInfo, "repo_id" | "status">>("/repos/", post({ github_url, force })),
  status: (id: string) => read<RepoInfo>(repo(id) + "/status"),
  deleteRepo: (id: string) => read(repo(id), { method: "DELETE" }),
  graph: (id: string) => read<GraphData>(repo(id) + "/graph"),
  file: (id: string, file: string) =>
    read<FileNode & { content: string }>(repo(id) + "/files/" + encodeURIComponent(file)),
  messages: (id: string) => read<ChatMessage[]>(repo(id) + "/messages"),
  clearMessages: (id: string) => read(repo(id) + "/messages", { method: "DELETE" }),
};

export async function streamChat(id: string, question: string, handlers: {
  onSources: (sources: Source[]) => void;
  onDelta: (text: string) => void;
  onError: (error: string) => void;
}, signal: AbortSignal) {
  try {
    const response = await request(repo(id) + "/chat", { ...post({ question }), signal });
    if (!response.body) throw new Error("Missing response stream");
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    let buffer = "";
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) throw new Error("Response ended before completion");
        const lines = (buffer + value).split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.startsWith("data:")) continue;
          const event = JSON.parse(line.slice(5));
          if (event.type === "done") return;
          if (event.type === "error") throw new Error(event.message);
          if (event.type === "sources") handlers.onSources(event.sources);
          if (event.type === "delta") handlers.onDelta(event.text);
        }
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
  } catch (error) {
    if (!signal.aborted) handlers.onError(error instanceof Error ? error.message : String(error));
  }
}
