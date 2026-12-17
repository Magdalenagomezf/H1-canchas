package middleware

import "github.com/gin-gonic/gin"

// SecurityHeaders sets the browser security headers on every response. The
// API only answers JSON, so its policy is the strictest one: load nothing,
// never be framed, send no referrer.
//
//   - Strict-Transport-Security: browsers only reach the API over HTTPS
//     for a year (ignored on plain HTTP, such as localhost).
//   - X-Content-Type-Options: browsers never guess a response's type.
//   - X-Frame-Options and frame-ancestors: no page can embed a response.
//   - Content-Security-Policy default-src 'none': a response opened in the
//     browser runs and loads nothing.
func SecurityHeaders() gin.HandlerFunc {
	return func(c *gin.Context) {
		h := c.Writer.Header()
		h.Set("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
		h.Set("X-Content-Type-Options", "nosniff")
		h.Set("X-Frame-Options", "DENY")
		h.Set("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
		h.Set("Referrer-Policy", "no-referrer")
		c.Next()
	}
}
