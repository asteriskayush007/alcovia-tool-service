
import express from "express";
import toolsRouter from "./routes/tools.routes.js";
import { reloadData } from "./services/dataService.js";
import { clearActionLog } from "./services/actionLogService.js";

const app = express();

app.use(express.json());

app.get("/health", (req, res) => {
  res.status(200).json({
    ok: true,
    message: "Alcovia Tool Service is running"
  });
});

app.post("/reset", (req, res) => {
  reloadData();
  clearActionLog();
  res.status(200).json({
    ok: true,
    data: {
      message: "Dataset and action log reset to original state."
    }
  });
});

// Register tool endpoints
app.use("/tools", toolsRouter);

// Fallback for unknown routes
app.use((req, res) => {
  res.status(404).json({
    ok: false,
    error: {
      code: "not_found",
      message: "Endpoint not found."
    }
  });
});

// Safe error handler (prevents leaking stack traces on malformed JSON or runtime errors)
app.use((err, req, res, next) => {
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({
      ok: false,
      error: {
        code: "invalid_request",
        message: "Malformed JSON request body."
      }
    });
  }

  return res.status(500).json({
    ok: false,
    error: {
      code: "invalid_request",
      message: "Internal server error."
    }
  });
});

export default app;
