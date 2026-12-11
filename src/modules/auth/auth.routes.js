import { Router } from "express";
import {
  login,
  bootstrapSuperAdmin,
  refresh,
  logout,
  logoutAll,
  me,
} from "./auth.controller.js";
import { verifyToken } from "../../middlewares/auth.middleware.js";

const router = Router();

router.post("/bootstrap-super-admin", bootstrapSuperAdmin);
router.post("/login", login);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.post("/logout-all", verifyToken, logoutAll);
router.get("/me", verifyToken, me);

export default router;
