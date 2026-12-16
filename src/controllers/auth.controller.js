import * as User from "../models/user.model.js";
import { hashPassword, verifyPassword } from "../utils/security.js";
import { signToken } from "../utils/token.js";
import { HttpError } from "../utils/HttpError.js";

export async function register(req, res) {
    const { fullName, email, password } = req.valid.body;

    if (await User.findByEmail(email)) {
        throw new HttpError(409, "Email đã được đăng ký");
    }

    const user = await User.create({ fullName, email, passwordHash: hashPassword(password) });
    res.status(201).json({ user, token: signToken(user) });
}

export async function login(req, res) {
    const { email, password } = req.valid.body;
    const found = await User.findByEmail(email);

    // Cùng một thông báo cho "sai email" và "sai mật khẩu" để không lộ email nào tồn tại
    const ok = found && verifyPassword(password, found.passwordHash);
    if (!ok) throw new HttpError(401, "Email hoặc mật khẩu không đúng");

    const { passwordHash: _omit, ...user } = found;
    res.json({ user, token: signToken(user) });
}

export async function me(req, res) {
    res.json(req.user);
}