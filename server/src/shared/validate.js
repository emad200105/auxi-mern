import { AppError } from './errors.js';

export function validateBody(schema) {
  return (req, res, next) => {
    // A request without a body still gets a message for each field.
    const result = schema.safeParse(req.body ?? {});
    if (!result.success) {
      const fields = {};
      for (const issue of result.error.issues) {
        fields[issue.path.join('.')] ??= issue.message;
      }
      return next(new AppError(400, 'invalid_input', 'Please check what you entered', fields));
    }
    req.body = result.data;
    next();
  };
}
