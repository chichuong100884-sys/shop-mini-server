import * as Product from "../models/product.model.js";
import { HttpError } from "../utils/HttpError.js";

// Không cần try/catch: Express 5 tự bắt lỗi của hàm async
export async function getAll(req, res) {
    res.json(await Product.findAll(req.valid.query));
}

export async function getById(req, res) {
    const product = await Product.findById(req.valid.params.id);
    if (!product) throw new HttpError(404, "Không tìm thấy sản phẩm");
    res.json(product);
}

export async function getSimilar(req, res) {
    res.json(await Product.findSimilar(req.valid.params.id, req.valid.query.limit));
}

export async function create(req, res) {
    const product = await Product.create(req.valid.body);
    res.status(201).json(product);
}

export async function update(req, res) {
    const product = await Product.update(req.valid.params.id, req.valid.body);
    if (!product) throw new HttpError(404, "Không tìm thấy sản phẩm");
    res.json(product);
}

export async function remove(req, res) {
    const deleted = await Product.remove(req.valid.params.id);
    if (!deleted) throw new HttpError(404, "Không tìm thấy sản phẩm");
    res.status(204).end();
}