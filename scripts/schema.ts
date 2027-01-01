import { writeFileSync } from "node:fs";
import { z } from "zod";
import { ConfigSchema } from "../src/config.js";

writeFileSync("schema.json", JSON.stringify(z.toJSONSchema(ConfigSchema, { io: "input" })));
