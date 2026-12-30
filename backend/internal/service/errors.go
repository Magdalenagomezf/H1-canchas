// internal/service/errors.go
package service

import "errors"

var (
	// auth
	ErrPhoneAlreadyExists = errors.New("el teléfono ya está registrado")
	ErrInvalidCredentials = errors.New("credenciales incorrectas")
	ErrUserInactive       = errors.New("usuario inactivo")
	// Login of one phone over its attempt limit; returned wrapped in a
	// TooManyAttemptsError, which says how long to wait.
	ErrTooManyAttempts = errors.New("demasiados intentos")

	// validaciones de usuario
	ErrNameRequired     = errors.New("el nombre es obligatorio")
	ErrPhoneRequired    = errors.New("el teléfono es obligatorio")
	ErrPasswordRequired = errors.New("la contraseña es obligatoria")
	ErrPasswordTooShort = errors.New("la contraseña debe tener al menos 8 caracteres")
	// Over maxPasswordBytes (the bcrypt limit). The limit counts bytes, not
	// characters ("ñ" is 2), so the message gives no number.
	ErrPasswordTooLong = errors.New("la contraseña es demasiado larga")

	// datos de contacto
	ErrInvalidPhone       = errors.New("el teléfono no es válido")
	ErrInvalidEmail       = errors.New("el email no es válido")
	ErrEmailRequired      = errors.New("el email es obligatorio")
	ErrEmailAlreadyExists = errors.New("el email ya está registrado")

	// login con Google y perfil
	ErrInvalidGoogleToken     = errors.New("No pudimos iniciar sesión con Google. Recargá la página y probá de nuevo.")
	ErrGoogleEmailNotVerified = errors.New("Tu cuenta de Google no tiene el email verificado. Verificalo en Google o registrate con tu teléfono.")
	ErrGoogleStaffAccount     = errors.New("Esta cuenta tiene que iniciar sesión con teléfono y contraseña")
	ErrGoogleAccountConflict  = errors.New("ese email ya está vinculado a otra cuenta de Google")
	ErrGoogleNotConfigured    = errors.New("El inicio de sesión con Google no está configurado")
	ErrNameTooLong            = errors.New("el nombre no puede superar los 100 caracteres")
	ErrProfilePhoneMissing    = errors.New("Cargá tu teléfono en Mi perfil para poder reservar")
	// The JWT is still valid but its user no longer exists (e.g. deleted by an admin).
	ErrSessionUserNotFound = errors.New("tu sesión ya no es válida, volvé a iniciar sesión")

	// restablecer contraseña: one generic message for unknown, used or
	// expired tokens and inactive users, so the cause is never revealed.
	ErrInvalidResetToken = errors.New("El link para restablecer la contraseña no es válido o ya venció. Pedí uno nuevo.")

	// genéricos — cualquier service los puede usar
	ErrNotFound     = errors.New("recurso no encontrado")
	ErrUnauthorized = errors.New("no autorizado")

	// spaces
	ErrSpaceNameRequired = errors.New("el nombre del espacio es obligatorio")
	ErrInvalidSpaceType  = errors.New("tipo de espacio inválido")
	ErrInvalidSpacePrice = errors.New("el precio del espacio debe ser mayor a cero")
	ErrTypePriceDiffers = errors.New("todos los espacios de un tipo cuestan lo mismo: cambiá el precio del tipo")
	ErrInvalidSpaceID    = errors.New("id de espacio inválido")
	ErrInvalidRole       = errors.New("rol inválido")

	ErrSlotLabelRequired       = errors.New("el label del slot es obligatorio")
	ErrSlotNotAvailable        = errors.New("el turno no está disponible")
	ErrTypeSlotNotOffered      = errors.New("ese horario no existe para ese tipo de espacio")
	ErrInvalidSlotTime         = errors.New("horario inválido, usá el formato HH:MM")
	ErrSlotDoesNotBelong       = errors.New("el slot no pertenece al espacio indicado")
	ErrBookingAlreadyCancelled = errors.New("la reserva ya está cancelada")
	ErrBookingAlreadyCompleted = errors.New("la reserva ya está finalizada")
	ErrInvalidBookingID        = errors.New("id de reserva inválido")
	ErrInvalidSlotID           = errors.New("id de slot inválido")
	ErrInvalidBookingDate      = errors.New("fecha de reserva inválida")

	// delete guards
	ErrUserHasBookings  = errors.New("el usuario tiene reservas asociadas y no puede eliminarse")
	ErrSpaceHasBookings = errors.New("el espacio tiene reservas asociadas y no puede eliminarse")
	ErrCannotDeleteSelf = errors.New("no podés eliminar tu propia cuenta")

	// pagos
	ErrBookingExpired                  = errors.New("la reserva expiró y el slot ya no está disponible")
	ErrBookingNotPayable               = errors.New("la reserva no admite pagos en su estado actual")
	ErrPaymentAlreadyCompleted         = errors.New("ese tramo de la reserva ya está pagado")
	ErrInvalidPaymentKind              = errors.New("tramo de pago inválido")
	ErrInvalidPaymentMethod            = errors.New("método de pago inválido")
	ErrInvalidPaymentStatus            = errors.New("estado de pago inválido")
	ErrCancelRequiresStaffAfterPayment = errors.New("una vez pagada la seña, solo el staff puede cancelar la reserva")
	ErrMercadoPagoUnavailable          = errors.New("mercado pago no está disponible en este momento")

	// cierre del día
	ErrInvalidCloseDate   = errors.New("fecha de cierre inválida")
	ErrCloseDateInFuture  = errors.New("no se puede cerrar un día que todavía no llegó")
	ErrInvalidCountedCash = errors.New("el efectivo contado no puede ser negativo")
	ErrCloseNotesTooLong  = errors.New("la nota no puede superar los 500 caracteres")
	ErrDayAlreadyClosed   = errors.New("ese día ya está cerrado")
	// A receptionist tried to collect or undo a collect of a closed day.
	ErrDayClosed                = errors.New("La caja de ese día ya está cerrada. Pedile al admin que haga la corrección.")
	ErrCorrectionReasonRequired = errors.New("La caja de ese día ya está cerrada: escribí el motivo.")
	ErrCorrectionReasonTooLong  = errors.New("el motivo no puede superar los 500 caracteres")

	// cobro manual: solo de una reserva confirmada que alguien tiene que pagar
	ErrCollectCancelled    = errors.New("Esta reserva está cancelada, no se puede cobrar.")
	ErrCollectExpired      = errors.New("Esta reserva está vencida, no se puede cobrar.")
	ErrCollectNotConfirmed = errors.New("Esta reserva no está confirmada, no se puede cobrar.")
	ErrCollectMaintenance  = errors.New("Es un bloqueo por mantenimiento, no se puede cobrar.")

	// anulación de cobros: solo el admin, siempre con motivo
	ErrVoidRequiresAdmin  = errors.New("Solo el admin puede anular un cobro. Pedile que lo anule.")
	ErrVoidReasonRequired = errors.New("escribí el motivo de la anulación")
	ErrNotVoidable        = errors.New("ese cobro no se puede anular: no está cobrado o se pagó por Mercado Pago")

	// turnos fijos y bloqueos de mantenimiento
	ErrInvalidWeekday        = errors.New("día de la semana inválido")
	ErrInvalidDateRange      = errors.New("el rango de fechas es inválido")
	ErrDateRangeTooLong      = errors.New("el rango de fechas no puede superar 1 año")
	ErrReasonRequired        = errors.New("el motivo es obligatorio")
	ErrBatchNotFound         = errors.New("turno fijo o bloqueo no encontrado")
	ErrBatchAlreadyCancelled = errors.New("el turno fijo o bloqueo ya está cancelado")
)
