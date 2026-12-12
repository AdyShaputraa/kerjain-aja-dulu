export interface FieldError {
  path: string;
  message: string;
}

export interface AppErrorOptions {
  type?: string;
  code?: string;
  errors?: FieldError[];
  cause?: unknown;
}

export class AppError extends Error {
  readonly status: number;
  readonly title: string;
  readonly detail: string;
  readonly type: string;
  readonly code?: string;
  readonly errors?: FieldError[];

  constructor(status: number, title: string, detail: string, options: AppErrorOptions = {}) {
    super(detail, { cause: options.cause });
    this.name = "AppError";
    this.status = status;
    this.title = title;
    this.detail = detail;
    this.type = options.type ?? "about:blank";
    this.code = options.code;
    this.errors = options.errors;
  }
}
