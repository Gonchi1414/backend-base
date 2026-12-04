import { Router } from "express";
import { verifyToken } from "../../middlewares/auth.middleware.js";
import {
  listUsers,
  getUser,
  createUser,
  updateUser,
  deleteUser,
} from "./user.controller.js";

const router = Router();

// Todas las rutas de /api/users requieren un JWT válido
router.use(verifyToken);

router.get("/", listUsers);
router.get("/:id", getUser);
router.post("/", createUser);
router.put("/:id", updateUser);
router.delete("/:id", deleteUser);

export default router;
