import express from "express";
import cors from "cors";
import helmet from "helmet";
import { prisma } from "./lib/prisma.js";
import { z } from "zod";

const app = express();

app.use(helmet());

app.use(
  cors({
    origin: process.env.WEB_ORIGIN || "http://localhost:3000",
  }),
);

app.use(express.json());

app.get("/api/health/db", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;

    res.status(200).json({
      database: "connected",
    });
  } catch (error) {
    console.error("Database connection failed:", error);

    res.status(503).json({
      database: "disconnected",
    });
  }
});

const createJobSchema = z.object({
  title: z.string().trim().min(1),
  company: z.string().trim().optional(),
  description: z.string().trim().min(1),
});

app.post("/api/jobs", async (req, res, next) => {
  const result = createJobSchema.safeParse(req.body);

  if (!result.success) {
    res.status(400).json({ errors: result.error.issues });
    return;
  }

  try {
    const job = await prisma.jobDescription.create({
      data: result.data,
    });

    res.status(201).json(job);
  } catch (error) {
    next(error);
  }
});

app.get("/api/jobs", async (_req, res, next) => {
  try {
    const jobs = await prisma.jobDescription.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
      // The list only needs summary fields. We'll load the full description
      // when someone opens a job.
      select: {
        id: true,
        title: true,
        company: true,
        createdAt: true,
      },
    });

    res.status(200).json(jobs);
  } catch (error) {
    next(error);
  }
});

export default app;
