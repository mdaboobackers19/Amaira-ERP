import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

/* =====================================================
   SEARCH SYSTEM CONFIGURATION POLICIES
===================================================== */

export const searchProfileOptions = async (req, res) => {
  try {
    const { search = "", type } = req.query;

    const options = await prisma.profileOption.findMany({
      where: {
        AND: [
          {
            OR: [
              { code: { contains: search, mode: "insensitive" } },
              { label: { contains: search, mode: "insensitive" } }
            ]
          },
          type ? { type } : {}
        ]
      },
      orderBy: { code: "asc" }
    });

    return res.json(options);

  } catch (err) {
    console.error("Search Error:", err);
    return res.status(500).json({
      message: "Search failed"
    });
  }
};


/* =====================================================
   GET SCOPED VALUES FOR A POLICY
===================================================== */

export const getOptionValues = async (req, res) => {
  try {
    const { code } = req.params;

    if (!code) {
      return res.status(400).json({
        message: "Policy code required"
      });
    }

    const values = await prisma.profileOptionValue.findMany({
      where: { optionCode: code },
      orderBy: [
        { level: "asc" },
        { createdAt: "asc" }
      ]
    });

    return res.json(values);

  } catch (err) {
    console.error("Load Error:", err);
    return res.status(500).json({
      message: "Load failed"
    });
  }
};


/* =====================================================
   SAVE SCOPED VALUE (STRICT MODE - NO DUPLICATES)
===================================================== */

export const saveScopedValue = async (req, res) => {
  try {
    const { code } = req.params;
    const { level, username, value } = req.body;

    if (!code || !level) {
      return res.status(400).json({
        message: "Missing required fields"
      });
    }

    /* ================= SITE LEVEL ================= */

    if (level === "SITE") {

      const existing = await prisma.profileOptionValue.findFirst({
        where: {
          optionCode: code,
          level: "SITE"
        }
      });

      if (existing) {
        return res.status(400).json({
          message:
            "Site override already exists. Please edit instead of adding duplicate."
        });
      }

      const created = await prisma.profileOptionValue.create({
        data: {
          optionCode: code,
          level: "SITE",
          username: null,
          value
        }
      });

      return res.json(created);
    }

    /* ================= USER LEVEL ================= */

    if (level === "USER") {

      if (!username) {
        return res.status(400).json({
          message: "Username required for USER level"
        });
      }

      const existing = await prisma.profileOptionValue.findFirst({
        where: {
          optionCode: code,
          level: "USER",
          username
        }
      });

      if (existing) {
        return res.status(400).json({
          message:
            `User override already exists for ${username}. Please edit instead.`
        });
      }

      const created = await prisma.profileOptionValue.create({
        data: {
          optionCode: code,
          level: "USER",
          username,
          value
        }
      });

      return res.json(created);
    }

    return res.status(400).json({
      message: "Invalid level"
    });

  } catch (err) {

    // Prisma unique constraint safety net
    if (err.code === "P2002") {
      return res.status(400).json({
        message: "Duplicate configuration not allowed."
      });
    }

    console.error("Save Error:", err);

    return res.status(500).json({
      message: "Internal Server Error"
    });
  }
};


/* =====================================================
   UPDATE EXISTING SCOPED VALUE
===================================================== */

export const updateScopedValue = async (req, res) => {
  try {
    const { id } = req.params;
    const { value } = req.body;

    const updated = await prisma.profileOptionValue.update({
      where: { id },
      data: { value }
    });

    return res.json(updated);

  } catch (err) {
    console.error("Update Error:", err);
    return res.status(500).json({
      message: "Update failed"
    });
  }
};


/* =====================================================
   DELETE SCOPED VALUE
===================================================== */

export const deleteScopedValue = async (req, res) => {
  try {
    const { code } = req.params;
    const { level, username } = req.body;

    const record = await prisma.profileOptionValue.findFirst({
      where: {
        optionCode: code,
        level,
        username: level === "USER" ? username : null
      }
    });

    if (!record) {
      return res.status(404).json({
        message: "Record not found"
      });
    }

    await prisma.profileOptionValue.delete({
      where: { id: record.id }
    });

    return res.json({
      message: "Deleted successfully"
    });

  } catch (err) {
    console.error("Delete Error:", err);
    return res.status(500).json({
      message: "Delete failed"
    });
  }
};