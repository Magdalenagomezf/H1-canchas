package main

import (
	"context"
	"log"
	"time"

	"H1-canchas/config"
	"H1-canchas/internal/controllers"
	"H1-canchas/internal/domain"
	"H1-canchas/internal/middleware"
	"H1-canchas/internal/ratelimit"
	"H1-canchas/internal/repository"
	"H1-canchas/internal/service"
	"H1-canchas/pkg/buildinfo"
	"H1-canchas/pkg/database"
	"H1-canchas/pkg/email"
	"H1-canchas/pkg/google"
	"H1-canchas/pkg/mercadopago"

	"github.com/gin-gonic/gin"
)

// googleVerifierAdapter adapts pkg/google (which must not import internal/)
// to the service.GoogleTokenVerifier port.
type googleVerifierAdapter struct {
	verifier *google.Verifier
}

func (a googleVerifierAdapter) Verify(ctx context.Context, credential string) (*service.GoogleIdentity, error) {
	identity, err := a.verifier.Verify(ctx, credential)
	if err != nil {
		return nil, err
	}
	return &service.GoogleIdentity{
		Sub:           identity.Sub,
		Email:         identity.Email,
		EmailVerified: identity.EmailVerified,
		Name:          identity.Name,
	}, nil
}

// bookingExpirySweeper es el subconjunto de BookingRepository que necesita
// el sweep de background para liberar holds de reservas 'pending' vencidas.
type bookingExpirySweeper interface {
	ExpireAllStalePending(ctx context.Context) (int64, error)
}

// runBookingExpirySweep corre en background y transiciona a 'expired'
// cualquier reserva 'pending' cuyo hold (expires_at) ya venció, sin
// depender de que alguien intente reservar ese mismo slot de nuevo.
func runBookingExpirySweep(repo bookingExpirySweeper, interval time.Duration) {
	ticker := time.NewTicker(interval)
	defer ticker.Stop()

	for range ticker.C {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		count, err := repo.ExpireAllStalePending(ctx)
		cancel()
		if err != nil {
			log.Printf("booking expiry sweep: %v", err)
			continue
		}
		if count > 0 {
			log.Printf("booking expiry sweep: %d reserva(s) expiradas", count)
		}
	}
}

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatal(err)
	}

	db, err := database.New(cfg.DSN)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	userRepo := repository.NewUserRepository(db)
	// A nil verifier (no GOOGLE_CLIENT_ID) makes POST /auth/google answer 503.
	var googleVerifier service.GoogleTokenVerifier
	if cfg.GoogleClientID == "" {
		log.Println("GOOGLE_CLIENT_ID no configurada: POST /auth/google responderá 503")
	} else {
		googleVerifier = googleVerifierAdapter{verifier: google.NewVerifier(cfg.GoogleClientID)}
	}
	userService := service.NewUserService(userRepo, cfg.JWTSecret, googleVerifier)
	// 5 login attempts per phone every 15 minutes; a successful login starts
	// the count over.
	userService.SetLoginLimiter(ratelimit.New(5, 15*time.Minute))
	authCtrl := controllers.NewAuthController(userService)

	spaceRepo := repository.NewSpaceRepository(db)
	spaceService := service.NewSpaceService(spaceRepo)
	spaceController := controllers.NewSpaceController(spaceService)

	mpClient, err := mercadopago.NewClient(cfg.MPAccessToken)
	if err != nil {
		log.Fatal(err)
	}

	bookingRepo := repository.NewBookingRepository(db)
	holdTTL := time.Duration(cfg.BookingHoldTTLMinutes) * time.Minute
	bookingService := service.NewBookingService(bookingRepo, userRepo, holdTTL, cfg.DepositPercentage)
	bookingCtrl := controllers.NewBookingController(bookingService)

	sweepInterval := time.Duration(cfg.BookingExpirySweepIntervalMinutes) * time.Minute
	go runBookingExpirySweep(bookingRepo, sweepInterval)

	bookingBatchRepo := repository.NewBookingBatchRepository(db)
	bookingBatchService := service.NewBookingBatchService(bookingBatchRepo, bookingRepo, bookingService)
	bookingBatchCtrl := controllers.NewBookingBatchController(bookingBatchService)

	paymentRepo := repository.NewPaymentRepository(db)
	cashCloseRepo := repository.NewCashCloseRepository(db)

	var emailSender service.EmailSender
	if cfg.ResendAPIKey == "" {
		log.Println("RESEND_API_KEY no configurada: los mails solo se loguean (destinatario y asunto), no se envían")
		emailSender = email.LogSender{}
	} else {
		emailSender = email.NewResendSender(cfg.ResendAPIKey, cfg.EmailFrom)
	}
	notificationService := service.NewNotificationService(bookingRepo, emailSender, cfg.FrontendURL)

	passwordResetRepo := repository.NewPasswordResetRepository(db)
	passwordResetService := service.NewPasswordResetService(userRepo, passwordResetRepo, emailSender, cfg.FrontendURL)
	passwordResetCtrl := controllers.NewPasswordResetController(passwordResetService)

	paymentService := service.NewPaymentService(paymentRepo, bookingRepo, mpClient, cfg.MPWebhookSecret, cfg.AllowedOrigin, cfg.MPWebhookURL, notificationService, cashCloseRepo)
	paymentCtrl := controllers.NewPaymentController(paymentService)

	cashCloseService := service.NewCashCloseService(cashCloseRepo)
	cashCloseCtrl := controllers.NewCashCloseController(cashCloseService)

	r := gin.Default()

	r.Use(middleware.SecurityHeaders())

	r.Use(func(c *gin.Context) {
		c.Header("Access-Control-Allow-Origin", cfg.AllowedOrigin)
		c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		c.Header("Access-Control-Allow-Headers", "Origin, Content-Type, Authorization")
		if c.Request.Method == "OPTIONS" {
			c.AbortWithStatus(204)
			return
		}
		c.Next()
	})

	// Requests per client IP to /auth/*, a loose cap against floods. The IP
	// can be faked (see RateLimitByIP), so the barrier against guessing
	// passwords is the per-phone login limit set on userService. High enough
	// for the CI's API and E2E suites, which send ~65 auth requests from one
	// IP in under a minute.
	auth := r.Group("/auth", middleware.RateLimitByIP(ratelimit.New(300, time.Minute)))
	{
		auth.POST("/register", authCtrl.Register)
		auth.POST("/login", authCtrl.Login)
		auth.POST("/google", authCtrl.GoogleLogin)
		auth.POST("/password-reset", passwordResetCtrl.Request)
		auth.POST("/password-reset/confirm", passwordResetCtrl.Confirm)
		auth.POST("/password-reset/check", passwordResetCtrl.Check)
	}

	commit := buildinfo.Commit()
	log.Printf("running commit %s", commit)
	r.GET("/health", controllers.NewHealthController(db, commit).Health)

	// Rutas públicas
	r.GET("/space-types", spaceController.GetTypes)
	r.GET("/availability", bookingCtrl.Availability)
	// Lo llama Mercado Pago directamente, no puede requerir JWT del front.
	r.POST("/payments/webhook", paymentCtrl.Webhook)

	// Rutas protegidas — requieren JWT válido
	protected := r.Group("/")
	protected.Use(middleware.Auth(cfg.JWTSecret))
	{
		// Any authenticated user, staff included.
		protected.GET("/me", authCtrl.GetMe)
		protected.PATCH("/me", authCtrl.UpdateMe)
		protected.GET("/admin/users", middleware.RequireRole(domain.RoleAdmin), authCtrl.ListUsers)
		protected.POST("/admin/users", middleware.RequireRole(domain.RoleAdmin), authCtrl.CreateStaff)
		protected.PATCH("/admin/users/:id/role", middleware.RequireRole(domain.RoleAdmin), authCtrl.UpdateRole)
		protected.DELETE("/admin/users/:id", middleware.RequireRole(domain.RoleAdmin), authCtrl.DeleteUser)
		// Which spaces there are, and how many, is only for staff.
		staffOnly := middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist)
		protected.GET("/spaces", staffOnly, spaceController.GetAll)
		protected.GET("/spaces/:id", staffOnly, spaceController.GetByID)
		protected.GET("/spaces/:id/slots", staffOnly, spaceController.GetSlots)
		protected.POST("/spaces", middleware.RequireRole(domain.RoleAdmin), spaceController.Create)
		protected.PUT("/spaces/:id", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), spaceController.Update)
		protected.PUT("/prices/:type", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), spaceController.SetTypePrice)
		protected.POST("/spaces/:id/slots", middleware.RequireRole(domain.RoleAdmin), spaceController.CreateSlot)
		protected.DELETE("/spaces/:id", middleware.RequireRole(domain.RoleAdmin), spaceController.Deactivate)
		protected.DELETE("/admin/spaces/:id", middleware.RequireRole(domain.RoleAdmin), spaceController.HardDelete)
		// Bookings
		protected.GET("/bookings", bookingCtrl.GetMyBookings)
		protected.GET("/bookings/:id", bookingCtrl.GetByID)
		protected.GET("/admin/bookings", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), bookingCtrl.GetAll)
		protected.POST("/bookings/manual", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), bookingCtrl.CreateManual)
		protected.POST("/bookings", bookingCtrl.Create)
		protected.PATCH("/bookings/:id/cancel", bookingCtrl.Cancel)
		// Turnos fijos (profesores) y bloqueos por mantenimiento
		protected.POST("/bookings/recurring", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), bookingBatchCtrl.CreateRecurring)
		protected.POST("/bookings/block", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), bookingBatchCtrl.CreateBlock)
		protected.GET("/bookings/batches", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), bookingBatchCtrl.GetAll)
		protected.PATCH("/bookings/batches/:id/cancel", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), bookingBatchCtrl.Cancel)
		// Payments
		protected.POST("/bookings/:id/payments", paymentCtrl.GeneratePreference)
		protected.PATCH("/bookings/:id/payment", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), paymentCtrl.MarkPayment)
		protected.GET("/admin/cash-close", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), cashCloseCtrl.GetDay)
		protected.POST("/admin/cash-close", middleware.RequireRole(domain.RoleAdmin, domain.RoleReceptionist), cashCloseCtrl.Close)
		protected.PATCH("/admin/cash-close", middleware.RequireRole(domain.RoleAdmin), cashCloseCtrl.Recount)
	}

	log.Println("Servidor corriendo en puerto " + cfg.Port)

	if err := r.Run(":" + cfg.Port); err != nil {
		log.Fatal(err)
	}
}
