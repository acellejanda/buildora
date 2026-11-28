import { HttpError } from "../controllers/project-resource/helpers.js";

export function authenticate(req, res, next) {
  if (!req.session?.user?.id) {
    if (
      req.originalUrl.includes("/api/") ||
      req.path.startsWith("/api")
    ) {
      return res.status(401).json({
        success: false,
        message: "Please log in first."
      });
    }

    return res.redirect("/login");
  }

  req.user = req.session.user;
  next();
}

export function csrf(req, res, next) {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    return next();
  }

  const expected = req.session?.csrfToken;
  const actual = req.get("X-CSRF-Token");

  if (!expected || !actual || expected !== actual) {
    return next(
      new HttpError(403, "Invalid CSRF token")
    );
  }

  next();
}