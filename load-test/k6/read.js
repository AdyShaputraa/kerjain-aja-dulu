/* global __ENV */
import { check, sleep } from "k6";
import http from "k6/http";

import { discover, pickBaseUrl, session } from "./lib/common.js";

const users = Number(__ENV.USERS || 400);

export const options = {
  scenarios: {
    browse: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: __ENV.RAMP_UP || "30s", target: users },
        { duration: __ENV.HOLD || "2m", target: users },
        { duration: __ENV.RAMP_DOWN || "30s", target: 0 },
      ],
      gracefulRampDown: "10s",
    },
    board500: {
      executor: "constant-vus",
      exec: "board500",
      vus: Number(__ENV.BOARD_USERS || 5),
      duration: __ENV.BOARD_DURATION || "150s",
      startTime: __ENV.RAMP_UP || "30s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{name:projects}": ["p(95)<300"],
    "http_req_duration{name:browse_snapshot}": ["p(95)<300"],
    "http_req_duration{name:views_list}": ["p(95)<500"],
    "http_req_duration{name:board_snapshot}": ["p(95)<2000"],
  },
};

export function setup() {
  const active = session();

  return { ...active, ...discover(active.headers) };
}

export default function (data) {
  const base = pickBaseUrl();
  const headers = data.headers;

  const projects = http.get(`${base}/api/v1/projects`, {
    headers,
    tags: { name: "projects" },
  });

  check(projects, { "projects 200": (result) => result.status === 200 });

  const board = http.get(`${base}/api/v1/boards/${data.browseBoardId}`, {
    headers,
    tags: { name: "board_get" },
  });

  check(board, { "board 200": (result) => result.status === 200 });

  const snapshot = http.get(`${base}/api/v1/boards/${data.browseBoardId}/snapshot`, {
    headers,
    tags: { name: "browse_snapshot" },
  });

  check(snapshot, { "snapshot 200": (result) => result.status === 200 });

  const listView = http.get(`${base}/api/v1/projects/${data.browseProjectId}/views/list?limit=50`, {
    headers,
    tags: { name: "views_list" },
  });

  check(listView, { "list view 200": (result) => result.status === 200 });

  sleep(0.5 + Math.random() * 1.5);
}

export function board500(data) {
  const base = pickBaseUrl();
  const snapshot = http.get(`${base}/api/v1/boards/${data.boardId}/snapshot`, {
    headers: data.headers,
    tags: { name: "board_snapshot" },
  });

  check(snapshot, {
    "500-card snapshot 200": (result) => result.status === 200,
    "500-card snapshot has cards": (result) => (result.json().snapshot.cards || []).length > 0,
  });

  sleep(1 + Math.random() * 2);
}
