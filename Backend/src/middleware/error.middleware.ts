import type { Request, Response, NextFunction } from "express";

interface HttpError extends Error {
  status?: number;
  statusCode?: number;
  type?: string;
}

export const errorMiddleware = (
  err: HttpError,
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (res.headersSent) {
    return next(err);
  }

  // Malformed JSON body from express.json()
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      success: false,
      message: "Malformed JSON payload",
    });
  }

  // Body size limit exceeded
  if (err.type === "entity.too.large" || err.status === 413) {
    return res.status(413).json({
      success: false,
      message: "Request payload too large",
    });
  }

  // CORS origin rejection
  if (err.message === "Origin not allowed by CORS") {
    return res.status(403).json({
      success: false,
      message: "CORS origin not allowed",
    });
  }

  const statusCode = err.statusCode ?? err.status ?? 500;
  if (statusCode >= 500) {
    console.error("Unhandled Server Error:", err.message);
    return res.status(500).json({
      success: false,
      message: "Internal server error",
    });
  }

  return res.status(statusCode).json({
    success: false,
    message: err.message || "Request failed",
  });
};
