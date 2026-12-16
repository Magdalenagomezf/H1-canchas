package middleware

import (
	"fmt"
	"math"
	"net/http"
	"strconv"
	"time"

	"H1-canchas/internal/ratelimit"

	"github.com/gin-gonic/gin"
)

// CodeTooManyAttempts is the "code" of every 429 answer.
const CodeTooManyAttempts = "too_many_attempts"

// RateLimitByIP answers 429 once a client IP used up its requests in the
// limiter's window. Every request counts, valid or not.
//
// The IP comes from Gin's ClientIP, which trusts X-Forwarded-For: a client can
// fake it, so this limit only stops careless floods. The real barrier against
// guessing passwords is the per-phone limit in the login.
func RateLimitByIP(l *ratelimit.Limiter) gin.HandlerFunc {
	return func(c *gin.Context) {
		if ok, wait := l.Allow(c.ClientIP()); !ok {
			TooManyAttempts(c, wait)
			return
		}
		c.Next()
	}
}

// TooManyAttempts aborts with 429, a Retry-After header and how many minutes
// to wait, rounded up.
func TooManyAttempts(c *gin.Context, wait time.Duration) {
	minutes := int(math.Ceil(wait.Minutes()))
	if minutes < 1 {
		minutes = 1
	}
	message := "Demasiados intentos. Probá de nuevo en 1 minuto."
	if minutes > 1 {
		message = fmt.Sprintf("Demasiados intentos. Probá de nuevo en %d minutos.", minutes)
	}

	c.Header("Retry-After", strconv.Itoa(int(math.Ceil(wait.Seconds()))))
	c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{
		"error": message,
		"code":  CodeTooManyAttempts,
	})
}
