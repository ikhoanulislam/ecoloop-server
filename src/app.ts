import operatorRecyclingRoutes from "./modules/recycling/operator-recycling.routes.js";
import customerAnalyticsRoutes from "./modules/analytics/customer-analytics.routes.js";
import notificationRoutes from "./modules/notifications/notification.routes.js";
import adminAnalyticsRoutes from "./modules/analytics/admin-analytics.routes.js";
import adminRecyclingCenterRoutes from "./modules/recycling-centers/admin-recycling-center.routes.js";
import operatorRecyclingCenterRoutes from "./modules/recycling-centers/operator-recycling-center.routes.js";

import paymentRoutes from "./modules/payments/payment.routes.js";
import { stripeWebhook } from "./modules/payments/payment-webhook.handler.js";

import operatorRequestRoutes from "./modules/requests/operator-request.routes.js";
import adminRequestRoutes from "./modules/requests/admin-request.routes.js";
import wasteUploadRoutes from "./modules/uploads/waste-upload.routes.js";
import requestRoutes from "./modules/requests/request.routes.js";
import areaRoutes from "./modules/areas/area.routes.js";
import uploadRoutes from "./modules/uploads/upload.routes.js";
import { databaseReady } from "./middlewares/database-ready.js";
import categoryRoutes from "./modules/categories/category.routes.js";
import operatorRoutes from "./modules/operators/operator.routes.js";
import protectedRoutes from "./modules/auth/protected.routes.js";
import { toNodeHandler } from "better-auth/node";
import { auth } from "./modules/auth/auth.js";
import { isDatabaseConnected } from "./config/database.js";
import aiRoutes from "./modules/ai/ai.routes.js";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";

import { env } from "./config/env.js";
import { errorHandler } from "./middlewares/error-handler.js";
import { notFound } from "./middlewares/not-found.js";

const app = express();

app.disable("x-powered-by");

app.use(helmet());

app.use(cors({
  origin: env.CLIENT_URL,
  credentials: true
}));

app.use(morgan("dev"));
app.use("/api", databaseReady);
app.all("/api/auth/*splat", toNodeHandler(auth));
app.post(
  "/api/payments/webhook",
  express.raw({
    type: "application/json",
    limit: "1mb"
  }),
  stripeWebhook
);

app.use(express.json({ limit: "1mb" }));
app.use("/api/ai", aiRoutes);
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

app.get("/", (_req, res) => {
  res.json({
    success: true,
    message: "Welcome to EcoLoop API",
    version: "1.0.0"
  });
});

app.get("/api/health", (_req, res) => {
  const databaseConnected = isDatabaseConnected();

  res.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    service: "EcoLoop API",
    version: "1.0.0",
    status: databaseConnected ? "running" : "degraded",
    database: databaseConnected ? "connected" : "disconnected",
    environment: env.NODE_ENV,
    uptime: process.uptime(),
    timestamp: new Date().toISOString()
  });
});

app.use("/api/access", protectedRoutes);

app.use("/api/operators", operatorRoutes);

app.use("/api/categories", categoryRoutes);

app.use("/api/uploads", uploadRoutes);
app.use("/api/uploads", wasteUploadRoutes);

app.use("/api/areas", areaRoutes);

app.use("/api/requests", requestRoutes);
app.use("/api/admin/requests", adminRequestRoutes);
app.use("/api/operator/requests", operatorRequestRoutes);

app.use("/api/payments", paymentRoutes);

app.use(
  "/api/admin/recycling-centers",
  adminRecyclingCenterRoutes
);

app.use(
  "/api/operator/recycling-centers",
  operatorRecyclingCenterRoutes
);

app.use("/api/admin/analytics", adminAnalyticsRoutes);

app.use("/api/notifications", notificationRoutes);

app.use("/api/customer/analytics", customerAnalyticsRoutes);

app.use("/api/operator/recycling", operatorRecyclingRoutes);

app.use(notFound);
app.use(errorHandler);

export default app;
