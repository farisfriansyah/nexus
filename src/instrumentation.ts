import type { Instrumentation } from "next";
import { errorDetails } from "@/lib/error-log";

export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  const methods = ["GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
  console.error("[error] Server request", {
    time: new Date().toISOString(),
    method: methods.includes(request.method) ? request.method : "OTHER",
    route: context.routePath,
    type: context.routeType,
    ...errorDetails(error)
  });
};
