/* global __ENV, __VU */
import { check } from "k6";
import http from "k6/http";

export function baseUrls() {
  const value = __ENV.BASE_URLS || __ENV.BASE_URL || "http://localhost:4000";

  return value
    .split(",")
    .map((url) => url.trim().replace(/\/+$/, ""))
    .filter((url) => url.length > 0);
}

export function baseUrl() {
  return baseUrls()[0];
}

export function pickBaseUrl() {
  const urls = baseUrls();

  return urls[__VU % urls.length];
}

export function credentials() {
  return {
    email: __ENV.LOAD_EMAIL || "owner@kerjain-aja-dulu.local",
    password: __ENV.LOAD_PASSWORD || "correct horse battery staple",
  };
}

export function login() {
  const response = http.post(`${baseUrl()}/api/v1/auth/login`, JSON.stringify(credentials()), {
    headers: { "Content-Type": "application/json" },
    tags: { name: "login" },
  });

  check(response, { "login 200": (result) => result.status === 200 });

  return response.json().accessToken;
}

export function session() {
  const token = __ENV.LOAD_TOKEN;
  const organizationId = __ENV.LOAD_ORGANIZATION_ID;

  if (token && organizationId) {
    return { token, organizationId, headers: authenticatedHeaders(token, organizationId) };
  }

  const loginToken = login();
  const headers = { Authorization: `Bearer ${loginToken}` };
  const me = http.get(`${baseUrl()}/api/v1/auth/me`, { headers, tags: { name: "me" } });

  check(me, { "me 200": (result) => result.status === 200 });

  const memberships = me.json().memberships || [];
  const membershipOrganizationId = memberships.length > 0 ? memberships[0].organizationId : "";

  return {
    token: loginToken,
    organizationId: membershipOrganizationId,
    headers: authenticatedHeaders(loginToken, membershipOrganizationId),
  };
}

export function authenticatedHeaders(token, organizationId) {
  return {
    Authorization: `Bearer ${token}`,
    ...(organizationId ? { "X-Organization-Id": organizationId } : {}),
  };
}

export function discover(headers) {
  const projects = http.get(`${baseUrl()}/api/v1/projects`, {
    headers,
    tags: { name: "projects" },
  });

  check(projects, { "projects 200": (result) => result.status === 200 });

  const projectKey = __ENV.PROJECT_KEY || "PERF";
  const project = (projects.json().projects || []).find((entry) => entry.key === projectKey);

  if (!project) {
    throw new Error(`Project ${projectKey} was not found. Run the demo seed first.`);
  }

  const boards = http.get(`${baseUrl()}/api/v1/projects/${project.id}/boards`, {
    headers,
    tags: { name: "boards" },
  });

  check(boards, { "boards 200": (result) => result.status === 200 });

  const boardList = boards.json().boards || [];
  const board = boardList.find((entry) => entry.name.includes("500")) || boardList[0];

  if (!board) {
    throw new Error("No board was found in the performance project.");
  }

  const snapshot = http.get(`${baseUrl()}/api/v1/boards/${board.id}/snapshot`, {
    headers,
    tags: { name: "board_snapshot" },
  });

  check(snapshot, { "snapshot 200": (result) => result.status === 200 });

  const payload = snapshot.json().snapshot || {};
  const lists = payload.lists || [];
  const cards = payload.cards || [];

  if (lists.length === 0) {
    throw new Error("The performance board has no lists.");
  }

  const browseProject =
    (projects.json().projects || []).find((entry) => entry.key !== projectKey) || project;
  const browseBoards = http.get(`${baseUrl()}/api/v1/projects/${browseProject.id}/boards`, {
    headers,
    tags: { name: "boards" },
  });
  const browseBoard = (browseBoards.json().boards || [])[0];

  if (!browseBoard) {
    throw new Error("No regular board was found for the browse scenario.");
  }

  return {
    projectId: project.id,
    boardId: board.id,
    listId: lists[0].id,
    cardId: cards.length > 0 ? cards[0].id : null,
    cardCount: cards.length,
    browseProjectId: browseProject.id,
    browseBoardId: browseBoard.id,
  };
}
