import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import * as generateProgram from "./generate_program";

const http = httpRouter();

// ✅ Basic health check route
http.route({
  path: "/ping",
  method: "GET",
  handler: httpAction(async () => {
    return new Response("pong", { status: 200 });
  }),
});

// ✅ Vapi route with CORS support
http.route({
  path: "/vapi/generate-program",
  method: "OPTIONS",
  handler: httpAction(async () => {
    return new Response(null, {
      status: 204,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
      },
    });
  }),
});

http.route({
  path: "/vapi/generate-program",
  method: "POST",
  handler: generateProgram.POST,
});


export default http;