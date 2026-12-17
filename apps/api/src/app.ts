import express from "express";
import cors from "cors";
import helmet from "helmet";
import { prisma } from "./lib/prisma.js";
import { z } from "zod";
import test from "node:test";
import { analyzeMatch } from "./analyze-match.js";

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

const createResumeSchema = z.object({
  label: z.string().trim().min(1),
  text: z.string().trim().min(1),
});

app.post("/api/resumes", async (req, res, next) => {
  const result = createResumeSchema.safeParse(req.body);

  if (!result.success) {
    res.status(400).json({ errors: result.error.issues });
    return;
  }

  try {
    const resume = await prisma.resumeVersion.create({
      data: result.data,
      // Return the ID the analysis endpoint will use to load this version.
      select: { id: true, label: true, createdAt: true },
    });
    res.status(201).json(resume);
  } catch (error) {
    next(error);
  }
});

app.get("/api/resumes", async (_req, res, next) => {
  try {
    const resumes = await prisma.resumeVersion.findMany({
      orderBy: { createdAt: "desc" },
      // The dropdown needs the label and ID. Express loads the text
      // from PostgreSQL when the user requests an analysis.
      select: {
        id: true,
        label: true,
        createdAt: true,
      },
    });

    res.status(200).json(resumes);
  } catch (error) {
    next(error);
  }
});

const analyzeJobSchema = createJobSchema.extend({
  resumeVersionId: z.string().uuid(),
});

app.post("/api/jobs/analyze", async (req, res, next) => {
  const userId = process.env.LOCAL_TEST_USER_ID;

  if (process.env.NODE_ENV !== "development" || !userId) {
    res.sendStatus(404);
    return;
  }

  const result = createJobSchema.safeParse(req.body);

  if (!result.success) {
    res.status(400).json({ errors: result.error.issues });
    return;
  }

  const jobData = result.data;

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        activeResumeVersion: {
          select: { id: true, userId: true, text: true },
        },
      },
    });

    if (!user) {
      res.status(404).json({ error: "Local test user not found." });
      return;
    }

    const resume = user.activeResumeVersion;

    // Check ownership before sending the selected resume to Ollama.
    if (!resume || resume.userId !== userId) {
      res.status(409).json({ error: "Activate a resume version first." });
      return;
    }

    const analysis = await analyzeMatch(resume.text, jobData.description);

    const job = await prisma.jobDescription.create({
      data: {
        ...jobData,
        analyses: {
          create: {
            ...analysis,
            // Record the exact version used, even if the selection changes later.
            resumeVersion: { connect: { id: resume.id } },
          },
        },
      },
      include: { analyses: true },
    });

    res.status(201).json(job);
  } catch (error) {
    next(error);
  }
});

app.put("/api/resumes/:id/activate", async (req, res, next) => {
  const userId = process.env.LOCAL_TEST_USER_ID;

  if (process.env.NODE_ENV !== "development" || !userId) {
    res.send(404);
    return;
  }

  const resumeId = z.string().uuid().safeParse(req.params.id);

  if (!resumeId.success) {
    res.status(400).json({
      error: "Inavlid resume version ID.",
    });
    return;
  }
  try {
    // Update the user only if the selected resume belongs to that user.
    const { count } = await prisma.user.updateMany({
      where: {
        id: userId,
        resumeVersions: { some: { id: resumeId.data } },
      },
      data: { activeResumeVersionId: resumeId.data },
    });

    if (count === 0) {
      res
        .status(404)
        .json({ error: "Resume version not found for this user." });
      return;
    }

    res.status(200).json({ activeResumeVersionId: resumeId.data });
  } catch (error) {
    next(error);
  }
});

export default app;
