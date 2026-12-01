const express = require("express");
const { notFound, errorHandler } = require("./middlewares/error.middleware");
const swimmerRoutes = require("./routes/swimmer.routes");
const parentRoutes = require("./routes/parent.routes");
const scheduleRoutes = require("./routes/schedule.routes");

const app = express();

app.use(express.json());

app.get("/api/v1/health", (req, res) => {
  res.json({ success: true, message: "Swyft API is running", data: null });
});

app.use("/api/v1/swimmers", swimmerRoutes);
app.use("/api/v1", parentRoutes);
app.use("/api/v1", scheduleRoutes);

app.use(notFound);
app.use(errorHandler);

module.exports = app;