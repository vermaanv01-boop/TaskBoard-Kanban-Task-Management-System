const TOKEN_KEY = 'taskboard_token';

export function getToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request(path, { method = 'GET', body, auth = true } = {}) {
  const headers = {};
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const token = getToken();
  if (auth && token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  if (res.status === 204) return null;

  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const error = new Error(data?.error || `Request failed (${res.status})`);
    error.status = res.status;
    throw error;
  }

  return data;
}

export const api = {
  register: (payload) =>
    request('/auth/register', { method: 'POST', body: payload, auth: false }),
  login: (payload) =>
    request('/auth/login', { method: 'POST', body: payload, auth: false }),
  me: () => request('/auth/me'),

  listBoards: () => request('/boards'),
  getBoard: (boardId, filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params.set(key, value);
      }
    });
    const query = params.toString();
    return request(`/boards/${boardId}${query ? `?${query}` : ''}`);
  },
  createBoard: (payload) => request('/boards', { method: 'POST', body: payload }),
  updateBoard: (boardId, payload) =>
    request(`/boards/${boardId}`, { method: 'PATCH', body: payload }),
  deleteBoard: (boardId) =>
    request(`/boards/${boardId}`, { method: 'DELETE' }),

  addMember: (boardId, payload) =>
    request(`/boards/${boardId}/members`, { method: 'POST', body: payload }),
  removeMember: (boardId, userId) =>
    request(`/boards/${boardId}/members/${userId}`, { method: 'DELETE' }),

  createColumn: (boardId, payload) =>
    request(`/boards/${boardId}/columns`, { method: 'POST', body: payload }),
  updateColumn: (boardId, columnId, payload) =>
    request(`/boards/${boardId}/columns/${columnId}`, { method: 'PATCH', body: payload }),
  deleteColumn: (boardId, columnId) =>
    request(`/boards/${boardId}/columns/${columnId}`, { method: 'DELETE' }),

  createTag: (boardId, payload) =>
    request(`/boards/${boardId}/tags`, { method: 'POST', body: payload }),
  updateTag: (boardId, tagId, payload) =>
    request(`/boards/${boardId}/tags/${tagId}`, { method: 'PATCH', body: payload }),
  deleteTag: (boardId, tagId) =>
    request(`/boards/${boardId}/tags/${tagId}`, { method: 'DELETE' }),

  createTask: (payload) => request('/tasks', { method: 'POST', body: payload }),
  getTask: (taskId) => request(`/tasks/${taskId}`),
  updateTask: (taskId, payload) =>
    request(`/tasks/${taskId}`, { method: 'PATCH', body: payload }),
  assignTask: (taskId, assigneeId) =>
    request(`/tasks/${taskId}/assignee`, {
      method: 'PATCH',
      body: { assigneeId },
    }),
  unassignTask: (taskId) =>
    request(`/tasks/${taskId}/assignee`, { method: 'DELETE' }),
  moveTask: (taskId, payload) =>
    request(`/tasks/${taskId}/move`, { method: 'PATCH', body: payload }),
  deleteTask: (taskId) => request(`/tasks/${taskId}`, { method: 'DELETE' }),
  createComment: (taskId, payload) =>
    request(`/tasks/${taskId}/comments`, { method: 'POST', body: payload }),
  deleteComment: (commentId) =>
    request(`/comments/${commentId}`, { method: 'DELETE' }),
};
