const app = require("./app");
const express = require("express"),
  path = require("path"),
  fs = require("fs");
const dist = path.join(__dirname, "../dist");
if (fs.existsSync(dist)) {
  app.use(express.static(dist));
  app.get("*", (req, res) => res.sendFile(path.join(dist, "index.html")));
}
app.listen(process.env.PORT || 3001, () =>
  console.log("CampusFind API running on port " + (process.env.PORT || 3001)),
);
