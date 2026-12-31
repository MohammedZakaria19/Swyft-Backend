const { z } = require("zod");

const goals = z.object({
  training_goals: z.array(z.enum(["speed", "endurance", "technique"])).min(1).refine(
    (values) => new Set(values).size === values.length, "الأهداف مكررة"
  ),
});
const history = z.object({
  exercise_id: z.string().trim().min(1).max(50),
  performed_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((s) => {
    const d = new Date(s + "T00:00:00Z");
    return !Number.isNaN(d.valueOf()) && d.toISOString().slice(0, 10) === s &&
      s <= new Date().toISOString().slice(0, 10);
  }, "تاريخ التنفيذ غير صالح"),
  notes: z.string().trim().max(1000).nullable().optional(),
});
const review = z.object({
  status: z.enum(["approved", "rejected"]),
  comment: z.string().trim().max(1000).nullable().optional(),
});
const recommendationParam = z.object({ recommendationId: z.coerce.number().int().positive() });

module.exports = { goals, history, review, recommendationParam };