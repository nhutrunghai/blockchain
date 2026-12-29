import cors from 'cors';
import express from 'express';
import morgan from 'morgan';
import authRoutes from './routes/auth.routes';
import { batchRouter } from './routes/batch.routes';
import publicRoutes from './routes/public.routes';
import demoRoutes from './routes/demo.routes';
import auditLogRoutes from './routes/audit-log.routes';
import advancedRoutes from './routes/advanced.routes';

export const app = express();
app.use(cors());
app.use(express.json({ limit: '32kb' }));
app.use(morgan('dev'));
app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', authRoutes);
app.use('/api/batches', batchRouter);
app.use('/api/public', publicRoutes);
app.use('/api/demo', demoRoutes);
app.use('/api/audit-logs', auditLogRoutes);
app.use('/api/blockchain', advancedRoutes);
app.use((_req, res) => res.status(404).json({ message: 'Endpoint không tồn tại.' }));
app.use((error: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(error);
  res.status(500).json({ message: 'Lỗi máy chủ.' });
});
