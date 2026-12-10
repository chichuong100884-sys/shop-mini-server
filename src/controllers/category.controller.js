import * as Category from "../models/category.model.js";

export async function getAll(req, res) {
    res.json(await Category.findAll());
}