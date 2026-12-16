import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";
const config = [...next, ...ts, // three.js objects are mutable by design; React Three Fiber code changes them inside effects and frame loops.
  { files: ["src/scenes/**"], rules: { "react-hooks/immutability": "off" } },
  { ignores: [".next/**", "next-env.d.ts", "drizzle/**", "test-results/**"] }];
export default config;
