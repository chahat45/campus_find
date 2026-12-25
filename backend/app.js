require("dotenv").config();
const express = require("express"),
  helmet = require("helmet"),
  rateLimit = require("express-rate-limit");
const connectDB = require("./config/db");
const app = express();
app.disable("x-powered-by");
if (process.env.VERCEL) app.set("trust proxy", 1);
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "same-origin" },
    contentSecurityPolicy: false,
  }),
);
app.use(express.json({ limit: "1.2mb" }));
app.use("/api", (req, res, next) => {
  res.set("Cache-Control", "no-store");
  next();
});
app.get("/api/health", (req, res) =>
  res.json({
    ok: true,
    databaseConfigured: !!process.env.MONGO_URI,
    authConfigured:
      !!process.env.JWT_SECRET && process.env.JWT_SECRET.length >= 32,
  }),
);
app.use("/api", async (req, res, next) => {
  try {
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32)
      throw new Error("JWT_SECRET missing or too short");
    await connectDB();
    next();
  } catch (err) {
    console.error("Database/config unavailable:", err.name);
    res.status(503).json({
      message:
        "Database is unavailable. Configure MONGO_URI and JWT_SECRET on the server.",
    });
  }
});
app.use(
  "/api/auth",
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message: "Too many requests. Try again later." },
  }),
  require("./routes/auth"),
);
app.use("/api/items", require("./routes/items"));
app.use("/api/admin", require("./routes/admin"));
app.use("/api/payments", require("./routes/payments"));
app.use("/api", (req, res) =>
  res.status(404).json({ message: "API route not found." }),
);
app.use((err, req, res, next) => {
  if (err.type === "entity.too.large")
    return res.status(413).json({ message: "Image or request is too large." });
  if (err.type === "entity.parse.failed")
    return res.status(400).json({ message: "Invalid JSON." });
  if (err.code === 11000)
    return res.status(409).json({ message: "This record already exists." });
  if (err.name === "ValidationError" || err.name === "CastError")
    return res.status(400).json({ message: "Invalid input." });
  console.error(err.name);
  res.status(500).json({ message: "Something went wrong. Please try again." });
});
module.exports = app;
