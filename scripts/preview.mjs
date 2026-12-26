import { createServer } from "node:http";
import { staticHandler } from "../lan/static.mjs";

const port = Number(process.env.PORT || 3000);
createServer(await staticHandler()).listen(port, "127.0.0.1", () => console.log(`오늘도 한 알   http://127.0.0.1:${port}/`));
