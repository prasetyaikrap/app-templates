#!/usr/bin/env node
import * as p from "@clack/prompts";
import { run } from "./cli.js";

run().catch((err) => {
  p.cancel(String(err?.message ?? err));
  process.exit(1);
});
