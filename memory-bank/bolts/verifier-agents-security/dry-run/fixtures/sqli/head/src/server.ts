import express from 'express';
import { getUser, searchUsers } from './routes/users.js';

const app = express();
app.get('/users', searchUsers);
app.get('/users/:id', getUser);
app.listen(Number(process.env.PORT ?? 8080));
