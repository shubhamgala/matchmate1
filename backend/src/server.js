
import express from "express";
import cors from "cors";
import dotenv from "dotenv";

dotenv.config();

const { default: aiRoutes } = await import("./routes/aiRoutes.js");

const app = express();
const PORT = process.env.PORT || 5000;

const allowedOrigins = (process.env.CORS_ORIGIN || "")
  .split(",")
  .map((o) => o.trim().replace(/\/+$/, ""))
  .filter(Boolean);

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.length === 0) {
        return callback(null, true);
      }
      const normalized = origin.replace(/\/+$/, "");
      if (allowedOrigins.includes(normalized)) {
        return callback(null, true);
      }
      return callback(new Error("Not allowed by CORS"));
    },
  }),
);
app.use(express.json());

// Register AI routes
app.use("/api/ai", aiRoutes);

// Health-check route
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "MATCHMATE backend is running!"
  });
});

app.listen(PORT, () => {
  console.log(`MATCHMATE backend running on http://localhost:${PORT}`);
});
