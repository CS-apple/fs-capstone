import express from "express";
import cors from "cors";
import usersRouter from "#api/grid-users";
import gridRouter from "#api/grid";
import battlerRouter from "#api/battlers";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.send("pinging app");
});

app.use("/users", usersRouter);
app.use("/grid", gridRouter);
app.use("/battlers", battlerRouter);

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).send("something went wrong");
});

export default app;
