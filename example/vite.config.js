import adapter from "@sveltejs/adapter-static";
import { sveltekit } from "@sveltejs/kit/vite";
import { tallaoStudio } from "tallao-studio";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [tallaoStudio(), sveltekit({ adapter: adapter({ fallback: "200.html" }) })],
});
