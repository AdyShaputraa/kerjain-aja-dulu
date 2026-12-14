/* global __ENV, __VU, __ITER */
import { check, sleep } from "k6";
import http from "k6/http";

import { discover, pickBaseUrl, session } from "./lib/common.js";

export const options = {
  scenarios: {
    write: {
      executor: "constant-vus",
      vus: Number(__ENV.USERS || 50),
      duration: __ENV.DURATION || "2m",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.01"],
    "http_req_duration{name:card_create}": ["p(95)<400"],
    "http_req_duration{name:card_update}": ["p(95)<300"],
    "http_req_duration{name:card_delete}": ["p(95)<300"],
  },
};

export function setup() {
  const active = session();

  return { ...active, ...discover(active.headers) };
}

export default function (data) {
  const base = pickBaseUrl();
  const headers = {
    ...data.headers,
    "Content-Type": "application/json",
  };
  const title = `load-test-${__VU}-${__ITER}-${Date.now()}`;
  const created = http.post(
    `${base}/api/v1/lists/${data.listId}/cards`,
    JSON.stringify({ title }),
    { headers, tags: { name: "card_create" } },
  );

  check(created, { "card created": (result) => result.status === 201 });

  const cardId = created.json().card?.id;

  if (!cardId) {
    return;
  }

  const updated = http.patch(
    `${base}/api/v1/cards/${cardId}`,
    JSON.stringify({ description: "load test update" }),
    { headers, tags: { name: "card_update" } },
  );

  check(updated, { "card updated": (result) => result.status === 200 });

  const deleted = http.del(`${base}/api/v1/cards/${cardId}`, null, {
    headers,
    tags: { name: "card_delete" },
  });

  check(deleted, { "card deleted": (result) => result.status === 204 });

  sleep(0.2 + Math.random() * 0.5);
}
