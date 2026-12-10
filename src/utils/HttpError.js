// Lỗi có kèm mã HTTP, ném ra ở model/controller, errorHandler sẽ trả về cho client
export class HttpError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}