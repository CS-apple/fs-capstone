import { Router } from "express";
import requireBody from "#middleware/requireBody";
import getUserFromToken from "#middleware/getUserFromToken";
import { createUser, getUserWithUsernameAndPassword } from "#db/queries/grid-users";
import { createToken } from "#utils/jwt";

const router = Router();

router.post("/register", requireBody(["username", "password"]), async (req, res) => {
  const { username, password } = req.body;
  const newUser = await createUser(username, password);
  const token = createToken({ id: newUser.id });
  res.status(201).json({ token });
});

router.post("/login", requireBody(["username", "password"]), async (req, res) => {
  const { username, password } = req.body;
  const user = await getUserWithUsernameAndPassword(username, password);
  if (!user) return res.status(401).send("invalid username or password");
  const token = createToken({ id: user.id });
  res.status(200).json({ token });
});

router.get("/me", getUserFromToken, async (req, res) => {
  res.status(200).json(req.user);
});

export default router;
