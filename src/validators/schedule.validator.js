const { z } = require("zod");
const { isoDate } = require("./common.validator");

const timeHHMM = z
  .string()
  .regex(/^([01]\d|2[0-3]):[0-5]\d$/, "الوقت لازم يكون بصيغة HH:MM");

const isoDateTime = z
  .string()
  .refine((v) => !Number.isNaN(Date.parse(v)), "تاريخ ووقت غير صالح");

// ---------- Schedules ----------
const createSchedule = z
  .object({
    group_id: z.number().int().positive(),
    pool_id: z.number().int().positive(),
    branch_id: z.number().int().positive().optional(),
    day_of_week: z.number().int().min(0).max(6, "اليوم من 0 (الأحد) إلى 6 (السبت)"),
    start_time: timeHHMM,
    end_time: timeHHMM,
    start_date: isoDate,
    end_date: isoDate.optional(),
  })
  .refine((v) => v.end_time > v.start_time, {
    message: "وقت النهاية لازم يكون بعد البداية",
    path: ["end_time"],
  })
  .refine((v) => !v.end_date || v.end_date >= v.start_date, {
    message: "تاريخ النهاية لازم يكون بعد البداية",
    path: ["end_date"],
  });

const updateSchedule = z
  .object({
    pool_id: z.number().int().positive().optional(),
    branch_id: z.number().int().positive().optional(),
    day_of_week: z.number().int().min(0).max(6).optional(),
    start_time: timeHHMM.optional(),
    end_time: timeHHMM.optional(),
    end_date: isoDate.nullable().optional(),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "لازم تبعتي حقل واحد على الأقل");

const generateSessions = z
  .object({ from: isoDate, to: isoDate })
  .refine((v) => v.to >= v.from, {
    message: "تاريخ النهاية لازم يكون بعد البداية",
    path: ["to"],
  });

// ---------- Sessions ----------
const createSession = z
  .object({
    group_id: z.number().int().positive(),
    pool_id: z.number().int().positive(),
    starts_at: isoDateTime,
    ends_at: isoDateTime,
    notes: z.string().max(1000).optional(),
  })
  .refine((v) => Date.parse(v.ends_at) > Date.parse(v.starts_at), {
    message: "ends_at لازم يكون بعد starts_at",
    path: ["ends_at"],
  });

const updateSession = z
  .object({
    pool_id: z.number().int().positive().optional(),
    starts_at: isoDateTime.optional(),
    ends_at: isoDateTime.optional(),
    notes: z.string().max(1000).nullable().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "لازم تبعتي حقل واحد على الأقل");

const updateSessionStatus = z.object({
  status: z.enum(["scheduled", "completed", "cancelled"], {
    message: "الحالة غير صالحة",
  }),
});

const assignLanes = z.object({
  lane_ids: z.array(z.number().int().positive()).min(1, "اختاري حارة واحدة على الأقل"),
});

const sessionsQuery = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  from: isoDate.optional(),
  to: isoDate.optional(),
  group_id: z.coerce.number().int().positive().optional(),
  status: z.enum(["scheduled", "completed", "cancelled"]).optional(),
});

module.exports = {
  createSchedule,
  updateSchedule,
  generateSessions,
  createSession,
  updateSession,
  updateSessionStatus,
  assignLanes,
  sessionsQuery,
};