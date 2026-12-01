
const prisma = require("../config/prisma");
const AppError = require("./AppError");

// بترجّع academyId بعد التأكد إن المستخدم يخصّه
const resolveAcademyId = async (req) => {
  const academyId = Number(req.headers["x-academy-id"]);

  if (!Number.isInteger(academyId) || academyId <= 0) {
    throw new AppError(400, "BAD_REQUEST", "الهيدر x-academy-id مطلوب");
  }

  const { userId, role } = req.user;

  const academy = await prisma.academy.findUnique({
    where: { id: academyId },
  });

  let allowed = false;

  if (academy) {
    if (role === "admin") {
      allowed = true;
    } else if (role === "academy_owner") {
      allowed = academy.ownerId === userId;
    } else if (role === "coach") {
      const membership = await prisma.coachMembership.findFirst({
        where: {
          coachId: userId,
          academyId,
          status: "ACTIVE",
        },
      });

      allowed = !!membership;
    } else if (role === "parent") {
      const link = await prisma.parentSwimmer.findFirst({
        where: {
          parentId: userId,
          academyId,
          isActive: true,
        },
      });

      allowed = !!link;
    } else if (role === "swimmer") {
      const swimmer = await prisma.swimmer.findFirst({
        where: {
          userId,
          academyId,
        },
      });

      allowed = !!swimmer;
    }
  }

  // نفس الرد لو الأكاديمية مش موجودة أو المستخدم مش تابع ليها
  if (!allowed) {
    throw new AppError(404, "NOT_FOUND", "الأكاديمية غير موجودة");
  }

  return academyId;
};

// أرقام السباحين المسموحة للأب أو السباح نفسه
const swimmerIdsOf = async (user, academyId) => {
  if (user.role === "parent") {
    const links = await prisma.parentSwimmer.findMany({
      where: {
        parentId: user.userId,
        isActive: true,
        ...(academyId && { academyId }),
      },
      select: {
        swimmerId: true,
      },
    });

    return links.map((link) => link.swimmerId);
  }

  const swimmer = await prisma.swimmer.findFirst({
    where: {
      userId: user.userId,
      ...(academyId && { academyId }),
    },
    select: {
      id: true,
    },
  });

  return swimmer ? [swimmer.id] : [];
};

module.exports = {
  resolveAcademyId,
  swimmerIdsOf,
};
