const prisma = require("../config/prisma");
const AppError = require("../utils/AppError");
const { success } = require("../utils/response");
const { resolveAcademyId } = require("../utils/academyAccess");
const { localToUtc, addDays } = require("../utils/time");
const { findSwimmer, findForFamily, isFamily } = require("./swimmer.controller");

const noteSelect = {
  id: true,
  swimmerId: true,
  sessionId: true,
  body: true,
  createdAt: true,
  updatedAt: true,
  coach: { select: { id: true, name: true } },
};

// الأهل: السباح من المسموح لهم بس. المدرب: سباحين جروباته. المالك: أكاديميته.
const authorizedSwimmer = (req, academyId, id) =>
  isFamily(req.user)
    ? findForFamily(id, req.user, academyId)
    : findSwimmer(id, academyId, req.user);

// ملاحظة بالـ id داخل الأكاديمية، والمدرب يشوف ملاحظاته هو بس (404 غير كده)
const findNote = async (noteId, academyId, user) => {
  const note = await prisma.coachNote.findFirst({
    where: {
      id: noteId,
      academyId,
      ...(user.role === "coach" && { coachId: user.userId }),
    },
  });

  if (!note) throw new AppError(404, "NOT_FOUND", "الملاحظة غير موجودة");
  return note;
};

// لو الملاحظة مرتبطة بجلسة: الجلسة في نفس الأكاديمية والسباح كان في جروبها
const assertSessionOfSwimmer = async (sessionId, swimmerId, academyId, user) => {
  const session = await prisma.session.findFirst({
    where: {
      id: sessionId,
      academyId,
      group: {
        ...(user.role === "coach" && { coachId: user.userId }),
        swimmerGroups: { some: { swimmerId } },
      },
    },
    select: { id: true },
  });

  if (!session) throw new AppError(404, "NOT_FOUND", "الجلسة غير موجودة");
};

// POST /swimmers/:id/notes
const create = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await findSwimmer(req.validated.params.id, academyId, req.user);
  const { body, session_id } = req.body;

  if (session_id) {
    await assertSessionOfSwimmer(session_id, swimmer.id, academyId, req.user);
  }

  const note = await prisma.coachNote.create({
    data: {
      academyId,
      swimmerId: swimmer.id,
      coachId: req.user.userId,
      sessionId: session_id ?? null,
      body,
    },
    select: noteSelect,
  });

  success(res, note, "تم إضافة الملاحظة", 201);
};

// GET /swimmers/:id/notes
const list = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const swimmer = await authorizedSwimmer(req, academyId, req.validated.params.id);
  const { page, limit, from, to } = req.validated.query;

  const where = {
    academyId,
    swimmerId: swimmer.id,
    ...((from || to) && {
      createdAt: {
        ...(from && { gte: localToUtc(from, "00:00") }),
        ...(to && { lt: localToUtc(addDays(to, 1), "00:00") }),
      },
    }),
  };

  const [items, total] = await Promise.all([
    prisma.coachNote.findMany({
      where,
      select: noteSelect,
      orderBy: { createdAt: "desc" },
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.coachNote.count({ where }),
  ]);

  success(res, { swimmerId: swimmer.id, items, page, limit, total }, "تم جلب الملاحظات");
};

// PATCH /notes/:noteId
const update = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const note = await findNote(req.validated.params.noteId, academyId, req.user);

  const updated = await prisma.coachNote.update({
    where: { id: note.id },
    data: { body: req.body.body },
    select: noteSelect,
  });

  success(res, updated, "تم تعديل الملاحظة");
};

// DELETE /notes/:noteId
const remove = async (req, res) => {
  const academyId = await resolveAcademyId(req);
  const note = await findNote(req.validated.params.noteId, academyId, req.user);

  await prisma.coachNote.delete({ where: { id: note.id } });
  success(res, null, "تم حذف الملاحظة");
};

module.exports = { create, list, update, remove };
