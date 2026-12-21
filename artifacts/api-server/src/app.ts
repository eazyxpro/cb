import express, { type Express } from "express";
import { clerkMiddleware } from "@clerk/express";
import pinoHttp from "pino-http";
import router from "./routes";
import { logger } from "./lib/logger";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";

const app: Express = express();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

// Keep the Clerk Frontend API proxy ahead of all body parsers.
app.use(CLERK_PROXY_PATH, clerkProxyMiddleware());
app.use(
  clerkMiddleware((req) => {
    const host = getClerkProxyHost(req);
    const protocol = req.headers["x-forwarded-proto"] || "https";
    return {
      publishableKey: process.env.CLERK_PUBLISHABLE_KEY,
      ...(process.env.NODE_ENV === "production" && host
        ? { proxyUrl: `${protocol}://${host}${CLERK_PROXY_PATH}` }
        : {}),
    };
  }),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use("/api", router);

export default app;
