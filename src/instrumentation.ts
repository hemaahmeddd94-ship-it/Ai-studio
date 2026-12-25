import type { Instrumentation } from "next";
import { reportUnhandledRequestError } from "@/lib/operational";

export const onRequestError: Instrumentation.onRequestError = async (
  error,
  request,
  context,
) => {
  reportUnhandledRequestError(error, {
    method: request.method,
    routePath: context.routePath,
    routeType: context.routeType,
  });
};
