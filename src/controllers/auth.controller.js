import { SESSION_DAYS } from "../constants.js";
import * as User from "../models/user.model.js";
import { HttpError } from "../utils/HttpError.js";
import { hashPassword, hashToken, newToken, verifyPassword } from "../utils/security.js";

async function startSession(userId) {
    const token = newToken();
    const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    await User.createSession(userId, hashToken(token), expires);
    return token;
}

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, phone: u.phone, role: u.role });

export async function register(req, res) {
    const { name, email, phone, password } = req.valid.body;
    if (await User.findByEmail(email)) throw new HttpError(409, "Email này đã được đăng ký");

    const user = await User.create({ email, name, phone, passwordHash: hashPassword(password) });
    res.status(201).json({ token: await startSession(user.id), user: publicUser(user) });
}

export async function login(req, res) {
    const { email, password } = req.valid.body;
    const user = await User.findByEmail(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
        throw new HttpError(401, "Email hoặc mật khẩu không đúng");
    }
    res.json({ token: await startSession(user.id), user: publicUser(user) });
}

export async function logout(req, res) {
    if (req.token) await User.deleteSession(hashToken(req.token));
    res.json({ ok: true });
}

export function me(req, res) {
    res.json(publicUser(req.user));
}