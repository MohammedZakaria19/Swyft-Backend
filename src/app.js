const express = require("express");
const { notFound, errorHandler } = require("./middlewares/error.middleware");

const authRoutes = require("./routes/auth.routes");
const academyRoutes = require("./routes/academy.routes");
const coachRoutes = require("./routes/coach.routes");
const groupRoutes = require("./routes/group.routes");
const swimmerRoutes = require("./routes/swimmer.routes");
const parentRoutes = require("./routes/parent.routes");
const scheduleRoutes = require("./routes/schedule.routes");
const attendanceRoutes = require("./routes/attendance.routes"); // <-- جديد
const coachNoteRoutes = require("./routes/coachNote.routes");
const performanceRoutes = require("./routes/performance.routes");
const subscriptionRoutes = require("./routes/subscription.routes");
const evaluationViewRoutes = require("./routes/evaluationView.routes");//w6
const outstandingRoutes = require("./routes/outstanding.routes");//w7
const reportRoutes = require("./routes/report.routes");//8

const app = express();

app.use(express.json());

// Railway بيفحص "/" في railway.json
app.get("/", (req, res) => {
  res.json({ message: "Swyft API is running" });
});

app.get("/api/v1/health", (req, res) => {
  res.json({ success: true, message: "Swyft API is running", data: null });
});

app.use("/api/auth", authRoutes);
app.use("/api/academies", academyRoutes);
app.use("/api/coaches", coachRoutes);
app.use("/api/groups", groupRoutes);
app.use("/api/v1/swimmers", swimmerRoutes);
app.use("/api/v1", parentRoutes);
app.use("/api/v1", scheduleRoutes);
app.use("/api/v1", attendanceRoutes); // <-- جديد
app.use("/api/v1", coachNoteRoutes);
app.use("/api/v1", performanceRoutes);
app.use("/api/v1", subscriptionRoutes);
app.use("/api/v1", evaluationViewRoutes);//w6
app.use("/api/v1", outstandingRoutes);//w7
app.use("/api/v1", reportRoutes);//w8

app.use(notFound);
app.use(errorHandler);

module.exports = app;
