package controllers

import (
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
)

// respondInternalError answers 500 with a generic message and logs the real
// cause with the route, so a failure in production can be traced. The cause
// never goes in the response: it can carry SQL or connection details.
func respondInternalError(c *gin.Context, err error) {
	route := c.FullPath()
	if route == "" {
		route = c.Request.URL.Path
	}
	log.Printf("ERROR %s %s: %v", c.Request.Method, route, err)
	c.JSON(http.StatusInternalServerError, gin.H{"error": "error interno"})
}
