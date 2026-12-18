import { connection } from './src/config/connect.mjs';

import ('dotenv/config')


const port = process.env.PORT || 3000

const express = import ('express');


const app = express;

console.log("port berjalan di ", port)

connection()