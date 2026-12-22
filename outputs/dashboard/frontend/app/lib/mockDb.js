import fs from 'fs';
import path from 'path';

const dbPath = path.join(process.cwd(), 'users_db.json');

function readDb() {
  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify({ users: [] }, null, 2));
  }
  return JSON.parse(fs.readFileSync(dbPath, 'utf-8'));
}

function writeDb(data) {
  fs.writeFileSync(dbPath, JSON.stringify(data, null, 2));
}

export function findUserByEmail(email) {
  const db = readDb();
  return db.users.find((u) => u.email.toLowerCase() === email.toLowerCase());
}

export function createUser({ name, email, password, avatar = '' }) {
  const db = readDb();
  const newUser = {
    id: Date.now().toString(),
    name,
    email: email.toLowerCase(),
    password, // Production me bcryptjs hash use karein
    avatar,
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);
  writeDb(db);
  return newUser;
}

export function updateUser(email, updates) {
  const db = readDb();
  const idx = db.users.findIndex((u) => u.email.toLowerCase() === email.toLowerCase());
  if (idx === -1) return null;
  db.users[idx] = { ...db.users[idx], ...updates };
  writeDb(db);
  return db.users[idx];
}