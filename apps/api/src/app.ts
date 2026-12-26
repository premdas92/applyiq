import express from "express";
import cors from "cors";
import helmet from "helmet";
import { prisma } from "./lib/prisma.js";
import { z } from "zod";
import test from "node:test";
import { analyzeMatch, generateCoverLetter } from "./analyze-match.js";
import multer from "multer";
import { PDFParse } from "pdf-parse";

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
  const userId = process.env.LOCAL_TEST_USER_ID;

  if (process.env.NODE_ENV !== "development" || !userId) {
    res.sendStatus(404);
    return;
  }

  try {
    const jobs = await prisma.jobDescription.findMany({
      // Only list jobs that this profile can open.
      where: {
        analyses: { some: { resumeVersion: { userId } } },
      },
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

app.get("/api/jobs/:id", async (req, res, next) => {
  const userId = process.env.LOCAL_TEST_USER_ID;

  if (process.env.NODE_ENV !== "development" || !userId) {
    res.sendStatus(404);
    return;
  }

  const jobId = z.string().uuid().safeParse(req.params.id);

  if (!jobId.success) {
    res.status(400).json({ error: "Invalid job ID." });
    return;
  }

  try {
    const ownedAnalysis = { resumeVersion: { userId } };

    const job = await prisma.jobDescription.findFirst({
      where: {
        id: jobId.data,
        analyses: { some: ownedAnalysis },
      },
      select: {
        id: true,
        title: true,
        company: true,
        description: true,
        analyses: {
          where: ownedAnalysis,
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          select: {
            id: true,
            score: true,
            matchedSkills: true,
            gaps: true,
            createdAt: true,
            resumeVersion: {
              select: { id: true, label: true },
            },
          },
        },
      },
    });
    if (!job) {
      res.status(404).json({
        error: "Saved analysis not found",
      });
      return;
    }
    res.json(job);
  } catch (error) {
    next(error);
  }
});

app.get("/api/analyses", async (_req, res, next) => {
  const userId = process.env.LOCAL_TEST_USER_ID;

  if (process.env.NODE_ENV !== "development" || !userId) {
    res.sendStatus(404);
    return;
  }

  try {
    const analyses = await prisma.jobAnalysis.findMany({
      // Scope each analysis through the owner of the resume version used.
      where: {
        resumeVersion: { userId },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 20,
      select: {
        id: true,
        score: true,
        fit: true,
        createdAt: true,
        job: {
          select: {
            id: true,
            title: true,
            company: true,
          },
        },
        resumeVersion: {
          select: {
            id: true,
            label: true,
          },
        },
      },
    });

    res.status(200).json(analyses);
  } catch (error) {
    next(error);
  }
});

app.get("/api/analyses/:id", async (req, res, next) => {
  const userId = process.env.LOCAL_TEST_USER_ID;

  if (process.env.NODE_ENV !== "development" || !userId) {
    res.sendStatus(404);
    return;
  }

  const analysisId = z.string().uuid().safeParse(req.params.id);

  if (!analysisId.success) {
    res.status(400).json({ error: "Invalid analysis ID." });
    return;
  }

  try {
    const analysis = await prisma.jobAnalysis.findFirst({
      // Check ownership in the same query that reads the saved result.
      where: {
        id: analysisId.data,
        resumeVersion: { userId },
      },
      select: {
        id: true,
        score: true,
        fit: true,
        fitReason: true,
        matchedSkills: true,
        gaps: true,
        createdAt: true,
        job: {
          select: {
            id: true,
            title: true,
            company: true,
            description: true,
          },
        },
        resumeVersion: {
          select: {
            id: true,
            label: true,
          },
        },
      },
    });

    if (!analysis) {
      res.status(404).json({ error: "Saved analysis not found." });
      return;
    }

    res.json(analysis);
  } catch (error) {
    next(error);
  }
});

app.post("/api/analyses/:id/cover-letter", async (req, res, next) => {
  const userId = process.env.LOCAL_TEST_USER_ID;

  if (process.env.NODE_ENV !== "development" || !userId) {
    res.sendStatus(404);
    return;
  }

  const analysisId = z.string().uuid().safeParse(req.params.id);

  if (!analysisId.success) {
    res.status(400).json({ error: "Invalid analysis ID." });
    return;
  }

  try {
    const analysis = await prisma.jobAnalysis.findFirst({
      where: {
        id: analysisId.data,
        resumeVersion: { userId },
      },
      select: {
        job: {
          select: { title: true, company: true, description: true },
        },
        resumeVersion: {
          select: { text: true },
        },
      },
    });

    if (!analysis) {
      res.status(404).json({ error: "Saved analysis not found." });
      return;
    }

    const result = await generateCoverLetter({
      jobTitle: analysis.job.title,
      company: analysis.job.company,
      jobDescription: analysis.job.description,
      resumeText: analysis.resumeVersion.text,
    });

    res.status(200).json(result);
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

const receiveResumePdf = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 0,
  },
}).single("resume");

app.post("/api/resumes/upload", async (req, res, next) => {
  const userId = process.env.LOCAL_TEST_USER_ID;

  if (process.env.NODE_ENV !== "development" || !userId) {
    res.sendStatus(404);
    return;
  }

  try {
    await new Promise<void>((resolve, reject) => {
      receiveResumePdf(req, res, (error: unknown) => {
        if (error) reject(error);
        else resolve();
      });
    });

    const file = req.file;

    if (!file) {
      res.status(400).json({ error: "Upload one PDF in the resume field." });
      return;
    }

    // Check the file bytes before passing the upload to the PDF parser.
    if (file.buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
      res.status(415).json({ error: "Upload a valid PDF file." });
      return;
    }

    let text: string;

    try {
      // Give the parser a copy and keep the original bytes for download.
      const parser = new PDFParse({ data: new Uint8Array(file.buffer) });

      try {
        const result = await parser.getText();
        text = result.pages
          .map((page) => page.text.trim())
          .join("\n\n")
          .trim();
      } finally {
        await parser.destroy();
      }
    } catch {
      res.status(422).json({ error: "Could not read this PDF." });
      return;
    }

    if (!text) {
      res.status(422).json({
        error: "This PDF has no selectable text. Upload a text-based PDF.",
      });
      return;
    }

    const resume = await prisma.$transaction(async (tx) => {
      const version = await tx.resumeVersion.create({
        data: {
          label: file.originalname,
          text,
          pdfData: new Uint8Array(file.buffer),
          userId,
        },
        select: { id: true, label: true, createdAt: true },
      });

      await tx.user.update({
        where: { id: userId },
        data: { activeResumeVersionId: version.id },
      });

      return version;
    });

    res.status(201).json({
      resume,
      activeResumeVersionId: resume.id,
    });
  } catch (error) {
    if (error instanceof multer.MulterError) {
      if (error.code === "LIMIT_FILE_SIZE") {
        res.status(413).json({ error: "The PDF must be 5 MiB or smaller." });
        return;
      }

      res.status(400).json({ error: "Upload one PDF in the resume field." });
      return;
    }

    next(error);
  }
});

app.get("/api/resumes", async (_req, res, next) => {
  const userId = process.env.LOCAL_TEST_USER_ID;

  if (process.env.NODE_ENV !== "development" || !userId) {
    res.sendStatus(404);
    return;
  }

  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        activeResumeVersionId: true,
        resumeVersions: {
          orderBy: {
            createdAt: "desc",
          },
          select: { id: true, label: true, createdAt: true },
        },
      },
    });

    if (!user) {
      res.status(404).json({ error: "Local test user not found" });
      return;
    }

    // Fetch IDs only. The Profile list doesn't need the PDF bytes.
    const pdfVersions = await prisma.resumeVersion.findMany({
      where: {
        userId,
        pdfData: { not: null },
      },
      select: { id: true },
    });

    const pdfVersionIds = new Set(pdfVersions.map((version) => version.id));

    res.json({
      resumes: user.resumeVersions.map((resume) => ({
        ...resume,
        hasPdf: pdfVersionIds.has(resume.id),
      })),
      activeResumeVersionId: user.activeResumeVersionId,
    });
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

app.get("/api/resumes/:id/pdf", async (req, res, next) => {
  const userId = process.env.LOCAL_TEST_USER_ID;

  if (process.env.NODE_ENV !== "development" || !userId) {
    res.sendStatus(404);
    return;
  }

  const resumeId = z.string().uuid().safeParse(req.params.id);

  if (!resumeId.success) {
    res.status(400).json({ error: "Invalid resume version ID." });
    return;
  }

  try {
    // Check ownership before reading the original file.
    const resume = await prisma.resumeVersion.findFirst({
      where: { id: resumeId.data, userId },
      select: { label: true, pdfData: true },
    });

    if (!resume?.pdfData) {
      res.status(404).json({ error: "Original resume PDF not found." });
      return;
    }

    // Let Express encode the uploaded filename for the response header.
    res.attachment(resume.label);

    if (req.query.download !== "1") {
      const disposition = res.get("Content-Disposition");

      if (disposition) {
        res.set(
          "Content-Disposition",
          disposition.replace(/^attachment\b/i, "inline"),
        );
      }
    }

    res.set("Content-Type", "application/pdf");
    res.set("Cache-Control", "private, no-store");
    res.send(Buffer.from(resume.pdfData));
  } catch (error) {
    next(error);
  }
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



export default app;
