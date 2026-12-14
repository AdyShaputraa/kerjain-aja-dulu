/* global __ENV */
import { check } from "k6";
import ws from "k6/ws";

import { discover, pickBaseUrl, session } from "./lib/common.js";

const connections = Number(__ENV.CONNECTIONS || 100);

export const options = {
  scenarios: {
    websocket: {
      executor: "per-vu-iterations",
      vus: connections,
      iterations: 1,
      maxDuration: __ENV.DURATION || "1m",
    },
  },
  thresholds: {
    ws_connecting: ["p(95)<1000"],
    ws_session_duration: ["p(95)>1000"],
    checks: ["rate>0.99"],
  },
};

export function setup() {
  const active = session();

  return { ...active, ...discover(active.headers) };
}

export default function (data) {
  const url = `${pickBaseUrl().replace(/^http/, "ws")}/socket.io/?EIO=4&transport=websocket`;
  const payload = JSON.stringify({
    token: data.token,
    organizationId: data.organizationId,
  });

  const response = ws.connect(url, {}, (socket) => {
    socket.on("open", () => {
      socket.send("40" + payload);
    });

    socket.on("message", (message) => {
      if (message === "2") {
        socket.send("3");
        return;
      }

      if (message.startsWith("40")) {
        socket.send(`42["board.join",{"boardId":"${data.boardId}"}]`);
        return;
      }

      if (message.includes("board.joined")) {
        check(true, { "board joined": (value) => value });
        socket.setTimeout(() => socket.close(), Number(__ENV.HOLD_MS || 5000));
      }
    });

    socket.on("error", () => {
      check(false, { "websocket error": (value) => value });
    });

    socket.setTimeout(() => socket.close(), Number(__ENV.TIMEOUT_MS || 30000));
  });

  check(response, { "websocket 101": (result) => result && result.status === 101 });
}
