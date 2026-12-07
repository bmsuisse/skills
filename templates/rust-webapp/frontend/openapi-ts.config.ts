import { defineConfig } from "@hey-api/openapi-ts";

export default defineConfig({
    client: "@hey-api/client-fetch",
    input: "./openapi.json",
    output: {
        path: "./src/lib/generated",
        postProcess: ["prettier"],
    },
    plugins: ["@tanstack/react-query", "zod", { name: "@hey-api/sdk", validator: { request: "zod" } }],
});
