import { Router, type IRouter } from "express";
import healthRouter from "./health";
import cbRouter from "./cb";
import cbBridgeRouter from "./cb-bridge";
import cbClientRouter from "./cb-client";

const router: IRouter = Router();

router.use(healthRouter);
router.use(cbRouter);
router.use(cbBridgeRouter);
router.use(cbClientRouter);

export default router;
