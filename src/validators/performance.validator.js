const { z } = require("zod");
const { pagination, isoDate } = require("./common.validator");

const futureSafeDate = isoDate
  .refine((value) => {
    const parsed = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(parsed.valueOf()) && parsed.toISOString().slice(0, 10) === value;
  }, "التاريخ غير صالح")
  .refine((value) => {
    const today = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
    return value <= today;
  }, "التاريخ لا يمكن أن يكون في المستقبل");

const stroke = z.enum(["FREESTYLE", "BACKSTROKE", "BREASTSTROKE", "BUTTERFLY"]);
const rating = z.number().int().min(1).max(5);
const requiredSkills = ["body_position", "leg_kick", "arm_stroke", "breathing"];
const answers = z.record(z.string().regex(/^[a-z][a-z0-9_]{1,49}$/), rating);

const evaluationBody = z.object({
  evaluation_date: futureSafeDate,
  overall_level: z.enum(["BEGINNER", "INTERMEDIATE", "ADVANCED"]),
  style: stroke,
  session_id: z.number().int().positive().nullable().optional(),
  answers,
  comment: z.string().trim().max(1000).nullable().optional(),
}).superRefine((value, ctx) => {
  for (const key of requiredSkills) {
    if (!(key in value.answers)) {
      ctx.addIssue({ code: "custom", path: ["answers", key], message: `التقييم مطلوب للمهارة ${key}` });
    }
  }
});

const createQuestion = z.object({
  key: z.string().trim().regex(/^[a-z][a-z0-9_]{1,49}$/, "المفتاح لازم يكون snake_case وبالإنجليزية"),
  label: z.string().trim().min(1).max(150),
});

const evaluationParam = z.object({ evaluationId: z.coerce.number().int().positive("المعرّف غير صالح") });
const timeTrialParam = z.object({ timeTrialId: z.coerce.number().int().positive("المعرّف غير صالح") });
const swimmerParam = z.object({ id: z.coerce.number().int().positive("معرّف السباح غير صالح") });
const listQuery = pagination.extend({ from: isoDate.optional(), to: isoDate.optional() });
const distance = z.coerce.number().int().refine((value) => [25, 50, 100, 200].includes(value), "المسافة تكون 25 أو 50 أو 100 أو 200 متر");
const compareQuery = z.object({ stroke, distance_m: distance });

const createTimeTrial = z.object({
  trial_type: z.enum(["morning", "drills", "endurance"]).optional(),
  stroke,
  distance_m: distance,
  time_seconds: z.number().finite().positive(),
  trial_date: futureSafeDate.optional(),
  session_id: z.number().int().positive().nullable().optional(),
});

const createTimeTrialVersion = z.object({
  time_seconds: z.number().finite().positive(),
  change_reason: z.string().trim().max(500).optional(),
});

module.exports = {
  evaluationBody,
  createQuestion,
  evaluationParam,
  timeTrialParam,
  swimmerParam,
  listQuery,
  compareQuery,
  createTimeTrial,
  createTimeTrialVersion,
};
