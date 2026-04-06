// ✅ COMPLETE REBUILD: profileOption.controller.js
// Oracle "Manage Administrator Profile Values" style
// Priority: USER → SITE → DEFAULT
// Supports full inline editing with user-level overrides

import prisma from "../lib/prisma.js";

/* ──────────────────────────────────────────────────────────────
   UTILITY: Resolve effective value for any option + user
   Priority: USER → SITE → DEFAULT
────────────────────────────────────────────────────────────── */
export const getProfileValue = async (optionCode, username = null) => {
  // Fetch both USER and SITE values in one query
  const values = await prisma.profileOptionValue.findMany({
    where: {
      optionCode,
      OR: [
        { level: "SITE",  username: "" },
		{ level: "USER",  username: username ?? "" },
      ],
    },
  });

  const userVal = values.find(v => v.level === "USER" && v.username === username);
  const siteVal = values.find(v => v.level === "SITE");

  // Get default from option definition
  const option = await prisma.profileOption.findUnique({ where: { code: optionCode } });

  if (userVal) return { value: userVal.value, source: "USER" };
  if (siteVal) return { value: siteVal.value, source: "SITE" };
  return { value: option?.defaultValue ?? null, source: "DEFAULT" };
};

/* ──────────────────────────────────────────────────────────────
   GET ALL OPTIONS WITH VALUES (Oracle-style grid)
   Returns: option + defaultValue + siteValue + userValue + effectiveValue
   ONE query — optimized with Promise.all
────────────────────────────────────────────────────────────── */
export const getAllOptionsWithValues = async (req, res) => {
  try {
    const { username } = req.query; // optional: for user-level view

    // Single batched fetch
    const [options, allValues] = await Promise.all([
      prisma.profileOption.findMany({ orderBy: { code: "asc" } }),
      prisma.profileOptionValue.findMany({
        where: {
          OR: [
            { level: "SITE" },
            ...(username ? [{ level: "USER", username }] : []),
          ],
        },
      }),
    ]);

    // Build lookup maps
    const siteMap = {};
    const userMap = {};
    for (const v of allValues) {
      if (v.level === "SITE") siteMap[v.optionCode] = v;
      if (v.level === "USER" && v.username === username) userMap[v.optionCode] = v;
    }

    const result = options.map(opt => {
      const siteEntry = siteMap[opt.code];
      const userEntry = userMap[opt.code];

      const siteValue      = siteEntry?.value  ?? null;
      const userValue      = userEntry?.value  ?? null;
      const effectiveValue = userValue ?? siteValue ?? opt.defaultValue;
      const effectiveSource= userValue ? "USER" : siteValue ? "SITE" : "DEFAULT";

      return {
        id:             opt.id,
        code:           opt.code,
        label:          opt.label,
        description:    opt.description,
        type:           opt.type,
        defaultValue:   opt.defaultValue,
        min:            opt.min,
        max:            opt.max,
        // Site level
        siteValue,
        siteValueId:    siteEntry?.id ?? null,
        siteOverridden: !!siteEntry,
        // User level
        userValue,
        userValueId:    userEntry?.id ?? null,
        userOverridden: !!userEntry,
        // Effective (for display)
        effectiveValue,
        effectiveSource,  // "USER" | "SITE" | "DEFAULT"
        // Legacy compatibility
        currentValue:   effectiveValue,
        isOverridden:   !!siteEntry || !!userEntry,
      };
    });

    return res.json(result);
  } catch (err) {
    console.error("getAllOptionsWithValues:", err);
    return res.status(500).json({ message: "Failed to load configuration" });
  }
};

/* ──────────────────────────────────────────────────────────────
   UPSERT SITE VALUE
────────────────────────────────────────────────────────────── */
export const upsertSiteValue = async (req, res) => {
  try {
    const { code }  = req.params;
    const { value } = req.body;

    if (value === undefined || value === null)
      return res.status(400).json({ message: "value is required" });

    const option = await prisma.profileOption.findUnique({ where: { code } });
    if (!option) return res.status(404).json({ message: `Option "${code}" not found` });

    if (option.type === "NUMBER") {
      const num = parseFloat(value);
      if (isNaN(num))                            return res.status(400).json({ message: "Must be a number" });
      if (option.min != null && num < option.min) return res.status(400).json({ message: `Min: ${option.min}` });
      if (option.max != null && num > option.max) return res.status(400).json({ message: `Max: ${option.max}` });
    }
    if (option.type === "BOOLEAN" && !["true","false"].includes(String(value).toLowerCase()))
      return res.status(400).json({ message: "Must be true or false" });

    const result = await prisma.profileOptionValue.upsert({
      where:  { unique_option_scope: { optionCode: code, level: "SITE", username: "" } },
      update: { value: String(value) },
      create: { optionCode: code, level: "SITE", username: "", value: String(value) },
    });

    return res.json({ message: "Site configuration saved", value: result });
  } catch (err) {
    console.error("upsertSiteValue:", err);
    return res.status(500).json({ message: "Save failed" });
  }
};

/* ──────────────────────────────────────────────────────────────
   UPSERT USER VALUE
────────────────────────────────────────────────────────────── */
export const upsertUserValue = async (req, res) => {
  try {
    const { code }           = req.params;
    const { value, username } = req.body;

    if (!username?.trim())
      return res.status(400).json({ message: "username is required" });

    if (value === undefined || value === null)
      return res.status(400).json({ message: "value is required" });

    const option = await prisma.profileOption.findUnique({ where: { code } });
    if (!option) return res.status(404).json({ message: `Option "${code}" not found` });

    const result = await prisma.profileOptionValue.upsert({
      where:  { unique_option_scope: { optionCode: code, level: "USER", username } },
      update: { value: String(value) },
      create: { optionCode: code, level: "USER", username, value: String(value) },
    });

    return res.json({ message: "User configuration saved", value: result });
  } catch (err) {
    console.error("upsertUserValue:", err);
    return res.status(500).json({ message: "Save failed" });
  }
};

/* ──────────────────────────────────────────────────────────────
   RESET SITE VALUE TO DEFAULT
────────────────────────────────────────────────────────────── */
export const resetToDefault = async (req, res) => {
  try {
    const { code } = req.params;

    await prisma.profileOptionValue.deleteMany({
      where: { optionCode: code, level: "SITE" },
    });

    const option = await prisma.profileOption.findUnique({ where: { code } });
    return res.json({ message: "Reset to default", defaultValue: option?.defaultValue });
  } catch (err) {
    return res.status(500).json({ message: "Reset failed" });
  }
};

/* ──────────────────────────────────────────────────────────────
   RESET USER VALUE
────────────────────────────────────────────────────────────── */
export const resetUserValue = async (req, res) => {
  try {
    const { code }    = req.params;
    const { username } = req.body;

    if (!username) return res.status(400).json({ message: "username required" });

    await prisma.profileOptionValue.deleteMany({
      where: { optionCode: code, level: "USER", username },
    });

    return res.json({ message: "User override removed" });
  } catch {
    return res.status(500).json({ message: "Reset failed" });
  }
};

/* ──────────────────────────────────────────────────────────────
   SEARCH OPTIONS
────────────────────────────────────────────────────────────── */
export const searchProfileOptions = async (req, res) => {
  try {
    const { search = "", type } = req.query;
    const options = await prisma.profileOption.findMany({
      where: {
        AND: [
          { OR: [
            { code:  { contains: search, mode: "insensitive" } },
            { label: { contains: search, mode: "insensitive" } },
          ]},
          type ? { type } : {},
        ],
      },
      orderBy: { code: "asc" },
    });
    return res.json(options);
  } catch {
    return res.status(500).json({ message: "Search failed" });
  }
};

/* ──────────────────────────────────────────────────────────────
   GET SCOPED VALUES FOR A CODE (legacy)
────────────────────────────────────────────────────────────── */
export const getOptionValues = async (req, res) => {
  try {
    const { code } = req.params;
    const values   = await prisma.profileOptionValue.findMany({
      where:   { optionCode: code },
      orderBy: [{ level: "asc" }, { createdAt: "asc" }],
    });
    return res.json(values);
  } catch {
    return res.status(500).json({ message: "Load failed" });
  }
};

/* ── Legacy compatibility ─────────────────────────────────── */
export const saveScopedValue    = upsertSiteValue;
export const updateScopedValue  = upsertSiteValue;
export const deleteScopedValue  = resetToDefault;
