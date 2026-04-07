import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import uploadRouter from "./upload.js";
import documentsRouter from "./documents.js";
import askRouter from "./ask.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use(uploadRouter);
router.use(documentsRouter);
router.use(askRouter);

export default router;
