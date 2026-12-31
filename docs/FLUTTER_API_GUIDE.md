# Swyft Backend API Guide for Flutter

مرجع الربط لتطبيق Flutter. أسماء المسارات والحقول مكتوبة كما هي في الـ backend.

## Base URL والاتصال

- محليًا على Android Emulator: `http://10.0.2.2:3000`.
- محليًا على iOS Simulator: `http://localhost:3000`.
- على موبايل حقيقي: استخدم IP الكمبيوتر على نفس شبكة Wi-Fi، مثل `http://192.168.x.x:3000`.
- في Railway أو أي نشر: استخدم رابط خدمة الـ API المنشور.
- المسارات ليست كلها تحت `/api/v1`: المصادقة `/api/auth`، الأكاديميات `/api/academies`، المدربون `/api/coaches`، والمجموعات `/api/groups`؛ باقي المسارات موضحة كاملة أدناه.

### Headers

لكل طلب JSON يرسل أو يستقبل JSON استخدم:

```http
Content-Type: application/json
Accept: application/json
```

للمسارات التي تتطلب تسجيل دخول:

```http
Authorization: Bearer <token>
```

للمسارات التي تعمل ضمن أكاديمية، أرسل كذلك:

```http
x-academy-id: <academyId>
```

يتم التحقق من أن المستخدم مسموح له بالدخول إلى الأكاديمية. لا ترسل `x-academy-id` عشوائيًا.

## الحسابات والصلاحيات

الأدوار المستخدمة: `admin`, `academy_owner`, `coach`, `parent`, `swimmer`.

- التسجيل العام ينشئ `academy_owner` أو `coach` فقط.
- ولي الأمر ينشئه مالك الأكاديمية من API، ثم يربطه بملف السباح.
- لا يوجد endpoint عام لإنشاء حساب `swimmer` أو ربطه بملف سباح؛ هذه الخطوة تحتاج إجراء onboarding من النظام أو الإدارة.
- `admin` لا يسجل من التسجيل العام.
- خزّن token في تخزين آمن في Flutter، وامسحه عند تسجيل الخروج. لا تضعه في logs.

## صيغة الرد والأخطاء

معظم المسارات الجديدة تستخدم الغلاف التالي:

```json
{"success":true,"message":"...","data":{}}
```

بعض المسارات القديمة ترجع كائنات مباشرة مثل `{ "academy": {} }` أو `{ "token": "...", "user": {} }`. اقرأ الرد حسب المسار، ولا تفترض أن كل البيانات دائمًا داخل `data`.

عند الخطأ غالبًا يكون الرد:

```json
{"success":false,"message":"...","errorCode":"VALIDATION_ERROR","errors":[{"field":"body.name","message":"..."}]}
```

أكواد شائعة: `401` يلزم تسجيل الدخول/Token غير صالح، `403` الدور غير مسموح، `404` العنصر أو الأكاديمية غير متاحين للمستخدم، `409` تعارض أو سجل مكرر، `422` بيانات غير صالحة، `500` خطأ بالخادم. بعض المسارات القديمة ترجع `{ "message": "..." }` بدون `success`.

## قواعد عامة للحقول

- الـ IDs أرقام صحيحة.
- pagination: `page` يبدأ من 1، `limit` افتراضيًا 20 والحد الأقصى 100. شكل القائمة غالبًا `{items, page, limit, total}`.
- التاريخ فقط: `YYYY-MM-DD`.
- وقت الجدول: `HH:mm` بنظام 24 ساعة.
- تاريخ ووقت الجلسة: ISO-8601، أرسل timezone أو offset، مثل `2026-12-08T18:00:00+02:00`.
- حقول الرد غالبًا camelCase مثل `fullName`, `academyId`, `startsAt`؛ بعض request bodies تستخدم snake_case مثل `full_name`, `group_id`.
- حالات الحضور: `present`, `absent`, `late`, `excused`.
- حالة الجلسة: `scheduled`, `completed`, `cancelled`.
- حالة السباح والجدول: `active`, `inactive`.
- رد المدرب على الدعوة: `ACTIVE` أو `DECLINED`.
- التوقيت المحلي للجدولة وحساب الحضور هو `Africa/Cairo`.

## Health

| Method | Endpoint | Auth | Header إضافي | الاستخدام والرد |
|---|---|---|---|---|
| GET | `/` | لا | — | فحص عام، يرجع `message`. |
| GET | `/api/v1/health` | لا | — | فحص API، يرجع `{success,message,data:null}`. |

## Auth

| Method | Endpoint | Auth | Body / Query | الرد |
|---|---|---|---|---|
| POST | `/api/auth/register` | لا | `{name,email,password,role}`. `role`: `academy_owner` أو `coach`; الاسم 2–100، كلمة المرور 8–72. | `201`, `{message,user}`. |
| POST | `/api/auth/login` | لا | `{email,password}`. | `{message,token,user}`. استخدم `token` في Authorization. |
| GET | `/api/auth/me` | أي مستخدم مسجل | — | `{user:{id,name,email,role,createdAt}}`. |

## Academies
كل المسارات التالية تتطلب `academy_owner` token. لا تحتاج `x-academy-id`؛ الأكاديمية محددة من المسار أو المستخدم.

| Method | Endpoint | Body / Query | الرد |
|---|---|---|---|
| POST | `/api/academies` | `{name,address?}` | `201`, `{message,academy}`. |
| GET | `/api/academies` | — | `{academies:[...]}` للأكاديميات التي يملكها المستخدم. |
| GET | `/api/academies/:id` | — | `{academy}`. |
| PATCH | `/api/academies/:id` | حقل واحد على الأقل من `{name,address}` | `{message,academy}`. |
| POST | `/api/academies/:academyId/coaches` | `{email}` لمدرب مسجل مسبقًا | `201`, `{message,membership}` بحالة `PENDING`. |
| GET | `/api/academies/:academyId/coaches` | — | `{memberships:[...]}`. |
| GET | `/api/academies/:academyId/groups` | — | `{groups:[...]}`. |

## Coaches and groups

| Method | Endpoint | الدور | Header | Body / Query والرد |
|---|---|---|---|---|
| GET | `/api/coaches/me/memberships` | coach | — | الدعوات والأكاديميات؛ الرد `{memberships:[...]}`. |
| PATCH | `/api/coaches/me/memberships/:id` | coach صاحب الدعوة | — | `{status:"ACTIVE"}` للقبول أو `DECLINED` للرفض؛ الرد `{message,membership}`. |
| POST | `/api/groups` | coach | — | `{name,academyId?}`؛ عند تمرير academyId يجب أن يكون المدرب عضوًا فعالًا. `201`, `{message,group}`. |
| GET | `/api/groups` | coach | — | `{groups:[...]}` لمجموعاته. |
| GET | `/api/groups/:id` | coach مالك المجموعة | — | `{group}`. |
| PATCH | `/api/groups/:id` | coach مالك المجموعة | — | `{name}`؛ الرد `{message,group}`. |
| DELETE | `/api/groups/:id` | coach مالك المجموعة | — | يحذف المجموعة؛ استخدمه فقط إذا لم تعد مرتبطة بسجلات أخرى. |

## Swimmers
كل المسارات تحتاج `x-academy-id`. الوصول للسباح يتقيد بالأكاديمية؛ المدرب يرى سباحي مجموعاته الحالية، وولي الأمر/السباح يرى الملفات المسموحة له.

| Method | Endpoint | الدور | Body / Query | الرد |
|---|---|---|---|---|
| GET | `/api/v1/swimmers` | admin, academy_owner, coach | `page?`, `limit?`, `status?` (`active/inactive`) | `{success,message,data:{items,page,limit,total}}`. |
| POST | `/api/v1/swimmers` | admin, academy_owner | `{full_name,date_of_birth,medical_notes?}` | `201`, بيانات السباح داخل `data`. |
| GET | `/api/v1/swimmers/:id` | كل الأدوار، مع صلاحية على السباح | — | بيانات السباح داخل `data`. |
| PATCH | `/api/v1/swimmers/:id` | admin, academy_owner | أي حقل واحد أو أكثر: `full_name`, `date_of_birth`, `medical_notes`؛ يمكن إرسال `medical_notes:null`. | السباح المعدل داخل `data`. |
| PATCH | `/api/v1/swimmers/:id/status` | admin, academy_owner | `{status:"active"}` أو `inactive` | السباح المعدل داخل `data`. |
| GET | `/api/v1/swimmers/:id/groups` | كل الأدوار، مع صلاحية على السباح | — | قائمة عضويات المجموعات داخل `data`. |
| POST | `/api/v1/swimmers/:id/parents` | admin, academy_owner | `{parent_id,relationship,is_primary?}` | `201`, سجل الربط داخل `data`. ولي الأمر يجب أن يكون موجودًا. |
| GET | `/api/v1/swimmers/:id/parents` | admin, academy_owner | — | قائمة روابط أولياء الأمور داخل `data`. |
| DELETE | `/api/v1/swimmers/:id/parents/:linkId` | admin, academy_owner | — | يعطّل الربط؛ الرد `data:null`. |

## Parents and swimmer self-service

| Method | Endpoint | الدور | Header | Body / Query والرد |
|---|---|---|---|---|
| POST | `/api/v1/parents` | admin, academy_owner | `x-academy-id` | `{name,email,password}`؛ ينشئ حساب ولي أمر، `201`, المستخدم داخل `data`. |
| GET | `/api/v1/parents` | admin, academy_owner | `x-academy-id` | `page?`, `limit?`; أولياء الأمور المرتبطون بالأكاديمية داخل `data:{items,page,limit,total}`. |
| GET | `/api/v1/parent/me/children` | parent | — | الأبناء المرتبطون بالحساب داخل `data` كقائمة. |
| GET | `/api/v1/swimmer/me` | swimmer | — | ملف السباح المرتبط بالحساب داخل `data`. |

## Group enrollment
كل المسارات تحت `/api/v1` وتحتاج `x-academy-id`.

| Method | Endpoint | الدور | Body / الرد |
|---|---|---|---|
| POST | `/api/v1/groups/:id/swimmers` | admin, academy_owner | `{swimmer_id,start_date}`؛ `201`, سجل العضوية داخل `data`. يمنع تداخل عضوية نفس السباح بالمجموعة. |
| GET | `/api/v1/groups/:id/swimmers` | admin, academy_owner, coach صاحب المجموعة | —؛ قائمة العضويات والسباحين داخل `data`. |
| PATCH | `/api/v1/groups/:id/swimmers/:enrollmentId` | admin, academy_owner | `{left_at}`؛ يحدد آخر يوم للعضوية، والرد داخل `data`. |

## Academy branches and pools
كل المسارات تحتاج `x-academy-id`. الفرع تابع للأكاديمية، وكل مسبح تابع لفرع.

| Method | Endpoint | الدور | الاستخدام |
|---|---|---|---|
| GET | `/api/v1/branches` | كل الأدوار المسموحة للأكاديمية | قائمة الفروع. يدعم `status` اختياريًا. |
| POST | `/api/v1/branches` | admin, academy_owner | `{name,address?,phone?,status?}`، يرجع الفرع داخل `data` بحالة 201. |
| GET | `/api/v1/branches/:id` | كل الأدوار المسموحة للأكاديمية | تفاصيل الفرع. |
| PATCH | `/api/v1/branches/:id` | admin, academy_owner | تعديل الاسم أو العنوان أو الهاتف أو الحالة. |
| GET | `/api/v1/pools` | كل الأدوار المسموحة للأكاديمية | قائمة المسابح، مع `branch_id` و`status` اختياريين. |
| POST | `/api/v1/pools` | admin, academy_owner | `{branch_id,name,length_meters,location?,status?}`، يرجع المسبح والفرع داخل `data` بحالة 201. |
| GET | `/api/v1/pools/:id` | كل الأدوار المسموحة للأكاديمية | تفاصيل المسبح والفرع. |
| PATCH | `/api/v1/pools/:id` | admin, academy_owner | تعديل بيانات المسبح أو الفرع التابع له. |

الحالة `active` أو `inactive`. الطول بالمتر كرقم موجب حتى منزلتين عشريتين.

## Schedules
كل المسارات تحتاج `x-academy-id`.

| Method | Endpoint | الدور | Body / Query والرد |
|---|---|---|---|
| GET | `/api/v1/schedules` | admin, academy_owner | —؛ قائمة الجداول داخل `data`. |
| POST | `/api/v1/schedules` | admin, academy_owner | `{group_id,pool_id,branch_id?,day_of_week,start_time,end_time,start_date,end_date?}`. `day_of_week`: الأحد 0 إلى السبت 6؛ النهاية بعد البداية. `201`, الجدول داخل `data`. |
| GET | `/api/v1/schedules/:id` | كل الأدوار مع صلاحية على الأكاديمية/المجموعة | —؛ الجدول داخل `data`. |
| PATCH | `/api/v1/schedules/:id` | admin, academy_owner | حقل واحد أو أكثر من `pool_id`, `branch_id`, `day_of_week`, `start_time`, `end_time`, `end_date` (تقبل null), `status` (`active/inactive`). |
| POST | `/api/v1/schedules/:id/sessions` | admin, academy_owner | `{from,to}` تاريخان `YYYY-MM-DD`؛ يولد الجلسات المطابقة ليوم الجدول، ويرجع `{created,skipped}` داخل `data`. الفترة القصوى سنة. |

يرجع الجدول `branchId` من فرع المسبح. عند إرسال `branch_id` يتحقق النظام من تطابقه مع المسبح. لتعيين الحارات يجب أن تكون `lane_ids` موجودة مسبقًا.

## Sessions
كل المسارات تحتاج `x-academy-id`.

| Method | Endpoint | الدور | Body / Query والرد |
|---|---|---|---|
| GET | `/api/v1/sessions` | كل الأدوار | `page?`, `limit?`, `from?`, `to?`, `group_id?`, `status?`; `data:{items,page,limit,total}`. |
| POST | `/api/v1/sessions` | admin, academy_owner | `{group_id,pool_id,starts_at,ends_at,notes?}`؛ أوقات ISO-8601 والنهاية بعد البداية. `201`, الجلسة داخل `data`. |
| GET | `/api/v1/sessions/:id` | كل الأدوار مع صلاحية على الجلسة | —؛ تفاصيل الجلسة داخل `data`. |
| PATCH | `/api/v1/sessions/:id` | admin, academy_owner | حقل واحد أو أكثر: `pool_id`, `starts_at`, `ends_at`, `notes` (تقبل null). لا تعدل وقت/حمام جلسة عليها حارات محجوزة قبل إلغاء الحجز. |
| PATCH | `/api/v1/sessions/:id/status` | admin, academy_owner | `{status:"scheduled"|"completed"|"cancelled"}`. |
| POST | `/api/v1/sessions/:id/lanes` | admin, academy_owner | `{lane_ids:[number,...]}`؛ الحارات يجب أن تكون فعالة وتتبع حمام الجلسة، ولا تتعارض زمنيًا. |
| GET | `/api/v1/me/schedule` | coach, parent, swimmer | `page?`, `limit?`, `from?`, `to?`, `status?`; جدول المستخدم داخل `data:{items,page,limit,total}`. |

## Attendance recording and viewing
كل المسارات تحتاج `x-academy-id`، بالإضافة إلى الدور الموضح.

| Method | Endpoint | الدور | Body / Query والرد |
|---|---|---|---|
| GET | `/api/v1/sessions/:id/attendance` | admin, academy_owner, coach | قائمة المؤهلين للجلسة وحالتهم وملخص `present/absent/late/excused/unrecorded` داخل `data`. |
| PUT | `/api/v1/sessions/:id/attendance` | admin, coach | `{records:[{swimmer_id,status,note?},...]}`. يسجل أو يحدث مجموعة؛ 1–200 سجل، لا تكرر السباح. لا يسجل لجلسة ملغاة أو سباح غير مؤهل. |
| PATCH | `/api/v1/sessions/:id/attendance/:swimmerId` | admin, coach | حقل واحد على الأقل من `{status,note}`؛ يتطلب وجود سجل سابق. |
| DELETE | `/api/v1/sessions/:id/attendance/:swimmerId` | admin فقط | يحذف سجل حضور واحد؛ لا ترسل body. |
| GET | `/api/v1/swimmers/:id/attendance` | كل الأدوار مع صلاحية على السباح | `page?`, `limit?`, `from?`, `to?`; يعيد السجل داخل `data:{swimmerId,items,page,limit,total}`. ملاحظة المدرب لا تظهر لولي الأمر/السباح. |
| GET | `/api/v1/swimmers/:id/attendance/rate` | كل الأدوار مع صلاحية على السباح | `asOf?=YYYY-MM-DD`; النسبة والحسابات داخل `data:{swimmerId,asOf,rate}`. الحساب لآخر 28 يومًا، و`INSUFFICIENT_DATA` تعني سجلات غير كافية. |
| GET | `/api/v1/parent/me/children/:id/attendance` | parent المرتبط بالسباح | `page?`, `limit?`, `from?`, `to?`; سجل الحضور والنسبة داخل `data`. |
| GET | `/api/v1/swimmer/me/attendance` | swimmer | `page?`, `limit?`, `from?`, `to?`; سجل الحضور والنسبة للسباح الحالي داخل `data`. |

مثال `PUT`:

```json
{
  "records": [
    {"swimmer_id": 12, "status": "present", "note": null},
    {"swimmer_id": 15, "status": "late", "note": "وصل متأخرًا"}
  ]
}
```

السجل غير المسجل لا يُحسب كغياب. حالات `excused` لا تدخل في مقام نسبة الحضور. التسجيل الجماعي يعمل كـ upsert.

## Coach Notes
كل المسارات تحتاج `x-academy-id`.

| Method | Endpoint | الدور | Body / Query والرد |
|---|---|---|---|
| GET | `/api/v1/swimmers/:id/notes` | كل الأدوار مع صلاحية على السباح | `page?`, `limit?`, `from?`, `to?`; `data:{swimmerId,items,page,limit,total}`. |
| POST | `/api/v1/swimmers/:id/notes` | admin, academy_owner, coach | `{body,session_id?}`. نص الملاحظة 1–2000 حرف؛ إذا أرسلت `session_id` يجب أن تكون الجلسة لنفس الأكاديمية والسباح. `201`, الملاحظة داخل `data`. |
| PATCH | `/api/v1/notes/:noteId` | admin, academy_owner، أو صاحب الملاحظة من coach | `{body}`؛ يعدل نص الملاحظة. |
| DELETE | `/api/v1/notes/:noteId` | admin, academy_owner، أو صاحب الملاحظة من coach | يحذف الملاحظة؛ `data:null`. |

الملاحظة المعادة تتضمن `id`, `swimmerId`, `sessionId`, `body`, `createdAt`, `updatedAt`, وبيانات المدرب `{id,name}`.

## Week 6: Evaluations and timing measurements

المسارات التالية تحتاج `Authorization: Bearer <token>` و`x-academy-id`، وتستخدم غلاف الرد `{success,message,data}`.

### Evaluation questions

| Method | Endpoint | الصلاحية | الاستخدام |
|---|---|---|---|
| GET | `/api/v1/evaluation-questions` | admin, academy_owner, coach | عرض مقياس 1–5 والمهارات الأساسية والأسئلة النشطة للأكاديمية. |
| POST | `/api/v1/evaluation-questions` | academy_owner | إضافة سؤال مخصص `{key,label}`؛ المفتاح snake_case بالإنجليزية. |

المهارات الأساسية: `body_position`, `leg_kick`, `arm_stroke`, `breathing` (مطلوبة)، و`turns_starts` (اختيارية). كل درجة رقم صحيح من 1 إلى 5.

### Evaluations

| Method | Endpoint | الصلاحية | الاستخدام |
|---|---|---|---|
| POST | `/api/v1/swimmers/:id/evaluations` | academy_owner, coach | إنشاء تقييم، الإصدار الأول. |
| GET | `/api/v1/swimmers/:id/evaluations` | كل الأدوار مع صلاحية على السباح | سجل تقييمات السباح؛ يدعم `page`, `limit`, `from`, `to`. |
| GET | `/api/v1/evaluations/:evaluationId` | كل الأدوار مع صلاحية على السباح | تفاصيل التقييم والإصدار الحالي. |
| POST | `/api/v1/evaluations/:evaluationId/versions` | academy_owner, coach | تصحيح بإضافة إصدار جديد؛ الإصدارات القديمة تظل محفوظة. |
| GET | `/api/v1/evaluations/:evaluationId/versions` | admin, academy_owner, coach | سجل الإصدارات بترتيب زمني. |
| GET | `/api/v1/swimmers/:id/progress` | كل الأدوار مع صلاحية على السباح | أحدث نتيجة وتغيرها مقارنة بالتقييم السابق لكل مهارة. |

مثال إنشاء تقييم أو تصحيحه:

```json
{
  "evaluation_date": "{{todayDate}}",
  "overall_level": "INTERMEDIATE",
  "style": "FREESTYLE",
  "session_id": 12,
  "answers": {
    "body_position": 4,
    "leg_kick": 3,
    "arm_stroke": 4,
    "breathing": 3,
    "turns_starts": 4
  },
  "comment": "Keep practicing turns."
}
```

`style` مطلوب عند إنشاء التقييم أو إصدار جديد. القيم `FREESTYLE`, `BACKSTROKE`, `BREASTSTROKE`, `BUTTERFLY`. يظهر في `currentVersion.style` وفي كل إصدار من سجل الإصدارات. الإصدارات القديمة التي لم يسجل لها نوع ترجع `null`.

`session_id` و`comment` اختياريان. تاريخ التقييم لا يقبل تاريخًا مستقبليًا. يمكن إضافة مفاتيح الأسئلة المخصصة التي رجعت من `GET /evaluation-questions` داخل `answers`.

### Timing measurements

| Method | Endpoint | الصلاحية | الاستخدام |
|---|---|---|---|
| POST | `/api/v1/swimmers/:id/time-trials` | academy_owner, coach | تسجيل قياس جديد، ويُحفظ الإصدار الأول تلقائيًا. |
| GET | `/api/v1/swimmers/:id/time-trials` | كل الأدوار مع صلاحية على السباح | قائمة القياسات؛ يدعم `page`, `limit`, `from`, `to`. |
| GET | `/api/v1/swimmers/:id/time-trials/compare?stroke=FREESTYLE&distance_m=50` | كل الأدوار مع صلاحية على السباح | مقارنة القياسات لنفس السباح والنوع والمسافة فقط. |
| POST | `/api/v1/time-trials/:timeTrialId/versions` | academy_owner, coach | تصحيح الزمن بإضافة إصدار، دون استبدال القديم. |
| GET | `/api/v1/time-trials/:timeTrialId/versions` | admin, academy_owner, coach | عرض سجل الإصدارات. |

مثال تسجيل قياس:

```json
{
  "stroke": "FREESTYLE",
  "distance_m": 50,
  "time_seconds": 42.35,
  "trial_date": "{{todayDate}}",
  "session_id": 12
}
```

`trial_date` و`session_id` اختياريان. الأنواع هي `FREESTYLE`, `BACKSTROKE`, `BREASTSTROKE`, `BUTTERFLY` والمسافات `25`, `50`, `100`, `200` متر. الزمن موجب. يسمح النظام بقياس واحد لكل سباح ونوع ومسافة في الجلسة نفسها.

## Week 7: Subscriptions and offline payments

كل المسارات تحتاج `x-academy-id`.

| Method | Endpoint | الصلاحية | الاستخدام |
|---|---|---|---|
| GET | `/api/v1/subscription-plans` | academy_owner, parent, swimmer | عرض الباقات النشطة. |
| POST | `/api/v1/subscription-plans` | academy_owner | إنشاء `{name,price,duration_days}`. |
| PATCH | `/api/v1/subscription-plans/:planId` | academy_owner | تعديل بيانات الباقة أو تعطيلها بـ`is_active:false`. |
| POST | `/api/v1/swimmers/:id/subscriptions` | academy_owner | إنشاء `{plan_id,start_date,amount_due}` للسباح. |
| GET | `/api/v1/subscriptions?status=ACTIVE&page=1&limit=20` | academy_owner | قائمة الاشتراكات مع المبلغ المدفوع والرصيد المتبقي. الحالة الافتراضية `ACTIVE`. |
| GET | `/api/v1/subscriptions/:subscriptionId` | academy_owner, parent, swimmer | تفاصيل الاشتراك والرصيد؛ الأسرة ترى السباحين المرتبطين فقط. |
| PATCH | `/api/v1/subscriptions/:subscriptionId/status` | academy_owner | تحديث الحالة إلى `ACTIVE`, `EXPIRED`, أو `CANCELLED`. |
| POST | `/api/v1/subscriptions/:subscriptionId/payments` | academy_owner | تسجيل دفعة يدوية. |
| GET | `/api/v1/subscriptions/:subscriptionId/payments` | academy_owner, parent, swimmer | سجل الدفعات، بما فيها الدفعات الملغاة وسبب الإلغاء. |
| POST | `/api/v1/payments/:paymentId/void` | academy_owner | إلغاء الدفعة بسبب إلزامي، مع الاحتفاظ بسجلها. |

مثال تسجيل اشتراك:

```json
{
  "plan_id": 1,
  "start_date": "{{todayDate}}",
  "amount_due": 1200
}
```

مثال تسجيل دفعة يدوية:

```json
{
  "amount": 500,
  "payment_date": "{{todayDate}}",
  "method": "CASH",
  "reference_number": "REC-2026-001"
}
```

`method` هو `CASH` أو `BANK_TRANSFER`. لا يقبل النظام دفعة أكبر من الرصيد المتبقي. الرصيد المتبقي = قيمة الاشتراك ناقص مجموع الدفعات ذات الحالة `RECORDED`. إلغاء الدفعة يغيّرها إلى `VOIDED` مع `reason`؛ لا يوجد حذف للدفعات أو دفع إلكتروني في هذا النطاق.

## Week 8: Dashboard and reports
كل المسارات تحتاج `x-academy-id`.

| Method | Endpoint | الدور | الاستخدام |
|---|---|---|---|
| GET | `/api/v1/dashboard/overview` | admin, academy_owner | أعداد السباحين والمدربين والمجموعات والجلسات اليوم، وملخص الحضور والماليات. |
| GET | `/api/v1/reports/attendance` | admin, academy_owner | تقرير آخر 28 يومًا. يدعم `asOf` و`group_id` اختياريًا. |
| GET | `/api/v1/reports/groups/:id/performance` | admin, academy_owner | مستويات أحدث تقييم ومتوسط المهارات وحضور المجموعة. |
| GET | `/api/v1/reports/finance` | academy_owner | الدفعات المسجلة والملغاة والمستحقات. يدعم `from` و`to`. |

نسبة الحضور تستبعد الجلسات الملغاة والمستقبلية. الجلسة التي لم يسجل لها حضور لا تحسب غيابًا. أقل من 4 جلسات مسجلة مؤهلة ترجع بيانات غير كافية. الحد المستخدم للتنبيه 60%.

التقرير المالي يعرض المستحقات الحالية، ويحسب المحصل خلال الفترة المطلوبة. الفترة الافتراضية آخر 28 يومًا.

## تكامل Flutter المقترح

1. أنشئ `ApiClient` واحدًا يضيف `Authorization` و`x-academy-id` عند الحاجة، ويضبط `Content-Type` لطلبات JSON.
2. افصل DTOs حسب مجموعة الـ API؛ لأن الأكاديميات والمجموعات القديمة تستخدم أغلفة رد مختلفة عن الردود داخل `data`.
3. خزّن `token`, `user.role`, والأكاديمية المختارة؛ لا ترسل academy header في المسارات التي لا تحتاجه.
4. تعامل مع `401` بمسح الجلسة والرجوع لتسجيل الدخول، ومع `403` كمنع صلاحية، واعرض `message` أو `errors[].message` لخطأ الإدخال.
5. بعد تسجيل الدخول، استخدم الدور لتحديد الواجهات: المدرب لإدارة مجموعاته والحضور، المالك لإدارة الأكاديمية والبيانات، ولي الأمر/السباح للقراءة الذاتية.
6. يجب تجهيز بيانات حمام السباحة والحارات وربط حساب السباح بملفه قبل أن يعتمد التطبيق على كل مسارات الجداول أو self-service.

## نتيجة الاختبار المحلي

في 2026-12-07 تم اختبار جميع مسارات التطبيق عبر السيرفر المحلي: **76 من 76 تحقق HTTP نجح**، وشملت فحوصات إنشاء/قراءة/تعديل/حذف، صلاحيات الحضور، والأدوار المختلفة. أُنشئت بيانات مؤقتة للاختبار ثم حُذفت، وتم التحقق من عدم بقاء سجلات أو حسابات تجريبية. هذا الاختبار على قاعدة `swyft_dev` المحلية.

### Week 6/7 local API verification (2026-12-11)

تم تشغيل 34 تحقق HTTP لمسارات التقييمات وقياسات الزمن والاشتراكات والمدفوعات المحلية؛ نجحت كلها. شملت التحققات الصلاحيات، التقييمات وإصدارات التصحيح، قياسات الزمن والمقارنة، الرصيد المتبقي، رفض الزيادة على الرصيد، وإلغاء الدفعة مع الاحتفاظ بسجلها. أُنشئت بيانات مؤقتة ثم حُذفت، وتم التأكد من عدم بقاء حسابات أو أكاديميات أو سباحين أو مجموعات للاختبار. الاختبار على `swyft_dev` المحلي.

## Week 9: F4 — Training Recommendations

تحتاج المسارات إلى `Authorization: Bearer <token>` و`x-academy-id`. يحدد مستوى السباح من أحدث تقييم، وتُرسل آخر نسخة من كل محاولة وقت. يحوّل الباك التقييمات إلى F2 ثم يرسل التقرير إلى F4. التوصيات تحفظ للمراجعة ولا تعني تنفيذ التمرين.

| Method | Endpoint | الاستخدام |
|---|---|---|
| GET | `/api/v1/swimmers/:id/training-goals` | جلب الأهداف |
| PUT | `/api/v1/swimmers/:id/training-goals` | حفظ الأهداف |
| GET | `/api/v1/swimmers/:id/training-history` | التمارين المنفذة |
| POST | `/api/v1/swimmers/:id/training-history` | تسجيل تمرين تم تنفيذه |
| POST | `/api/v1/swimmers/:id/training-recommendations` | توليد وحفظ توصيات بحالة pending |
| GET | `/api/v1/swimmers/:id/training-recommendations` | الخطط والتوصيات وحالات المراجعة |
| PATCH | `/api/v1/training-recommendations/:recommendationId/review` | موافقة أو رفض المدرب |

القراءة للمالك والمدرب وadmin. الكتابة للمالك والمدرب ضمن الأكاديمية والمجموعات المسموح بها. لا يمكن مراجعة التوصية مرتين.

```json
{"training_goals":["speed","technique"]}
```

```json
{"exercise_id":"EX001","performed_on":"2026-11-20","notes":"Completed"}
```

```json
{"status":"approved","comment":"مناسب للسباح"}
```

الأهداف المتاحة speed وendurance وtechnique. يحتفظ الباك ببيانات التوصية الأصلية في `details` وبحالة المراجعة في `status` مع `reviewedBy` و`reviewedAt` و`reviewComment`. سجل التنفيذ مستقل، ولا يسجل بمجرد الموافقة. مصدر معرفات التمارين كتالوج F4 لدى فريق AI، ويحتاج اعتماد المدربين. حاليًا يستبعد F4 كل التمارين المسجلة سابقًا دون حد زمني.

اضبط `AI_BASE_URL` في بيئة تشغيل الباك، مثل `http://127.0.0.1:8000` عند تشغيل FastAPI محليًا. يلزم عنوان يمكن للباك الوصول إليه في النشر. عند غياب الخدمة يرجع 503. إذا لم توجد أهداف أو تقييم يرجع 422. الرد الناجح قد يحتوي قائمة فارغة وتحذيرات داخل metadata.