import express from 'express';
import { getUser } from './routes/users.js';

const app = express();
app.get('/users/:id', getUser);
app.listen(Number(process.env.PORT ?? 8080));
