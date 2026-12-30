package service

import (
	"context"
	"errors"
	"testing"

	"H1-canchas/internal/domain"
)

func (m *mockSpaceRepo) GetTypePrice(ctx context.Context, spaceType string) (*float64, error) {
	if m.getTypePriceFn != nil {
		return m.getTypePriceFn(ctx, spaceType)
	}
	return nil, nil
}

func (m *mockSpaceRepo) SetTypePrice(ctx context.Context, spaceType string, price float64) (bool, error) {
	if m.setTypePriceFn != nil {
		return m.setTypePriceFn(ctx, spaceType, price)
	}
	return true, nil
}

func pesos(v float64) *float64 { return &v }

func TestSpaceService_Create_TakesThePriceOfItsType(t *testing.T) {
	cases := []struct {
		name    string
		current *float64
		sent    *float64
		want    float64
		wantErr error
	}{
		{"first of its type sets it", nil, pesos(1500.0), 1500, nil},
		{"first of its type needs one", nil, nil, 0, ErrInvalidSpacePrice},
		{"the next ones take it", pesos(1500.0), nil, 1500, nil},
		{"the same price is fine", pesos(1500.0), pesos(1500.0), 1500, nil},
		{"the same price in cents is fine", pesos(1500.0), pesos(1500.004), 1500, nil},
		{"a cent more is rejected", pesos(1500.0), pesos(1500.01), 0, ErrTypePriceDiffers},
		{"another price is rejected", pesos(1500.0), pesos(2000.0), 0, ErrTypePriceDiffers},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			var saved *domain.Space
			svc := NewSpaceService(&mockSpaceRepo{
				getTypePriceFn: func(_ context.Context, spaceType string) (*float64, error) {
					if spaceType != domain.SpaceTypePadel {
						t.Errorf("asked the price of %q", spaceType)
					}
					return tc.current, nil
				},
				createFn: func(_ context.Context, s *domain.Space) (int64, error) { saved = s; return 1, nil },
			})
			_, err := svc.Create(context.Background(), "Cancha", domain.SpaceTypePadel, nil, tc.sent)
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("got %v, want %v", err, tc.wantErr)
			}
			if (saved != nil) != (tc.wantErr == nil) {
				t.Fatalf("saved %+v with error %v", saved, err)
			}
			if saved != nil && saved.PricePerSlot != tc.want {
				t.Errorf("saved price %v, want %v", saved.PricePerSlot, tc.want)
			}
		})
	}
}

func TestSpaceService_Update_RejectsAnotherPrice(t *testing.T) {
	updated := false
	svc := NewSpaceService(&mockSpaceRepo{
		getByIDFn:      func(context.Context, int64) (*domain.Space, error) { return activeSpace(), nil },
		getTypePriceFn: func(context.Context, string) (*float64, error) { return pesos(1500.0), nil },
		updateFn:       func(context.Context, int64, string, *string) error { updated = true; return nil },
	})
	if err := svc.Update(context.Background(), 1, "Cancha", nil, pesos(2000.0)); !errors.Is(err, ErrTypePriceDiffers) || updated {
		t.Errorf("got %v (updated %v), want ErrTypePriceDiffers", err, updated)
	}
	if err := svc.Update(context.Background(), 1, "Cancha", nil, pesos(1500.0)); err != nil || !updated {
		t.Errorf("same price: got %v (updated %v)", err, updated)
	}
}

func TestSpaceService_SetTypePrice(t *testing.T) {
	dbErr := errors.New("db down")
	cases := []struct {
		name      string
		spaceType string
		price     float64
		found     bool
		repoErr   error
		wantErr   error
	}{
		{"changes it", domain.SpaceTypePadel, 2000, true, nil, nil},
		{"unknown type", "tenis", 2000, true, nil, ErrInvalidSpaceType},
		{"zero", domain.SpaceTypePadel, 0, true, nil, ErrInvalidSpacePrice},
		{"less than a cent", domain.SpaceTypePadel, 0.001, true, nil, ErrInvalidSpacePrice},
		{"no spaces of the type", domain.SpaceTypeFutbol, 2000, false, nil, ErrNotFound},
		{"database error", domain.SpaceTypePadel, 2000, false, dbErr, dbErr},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			svc := NewSpaceService(&mockSpaceRepo{
				setTypePriceFn: func(context.Context, string, float64) (bool, error) { return tc.found, tc.repoErr },
			})
			if err := svc.SetTypePrice(context.Background(), tc.spaceType, tc.price); !errors.Is(err, tc.wantErr) {
				t.Errorf("got %v, want %v", err, tc.wantErr)
			}
		})
	}
}

// If the spaces of a type ever differ, editing one and sending back its own
// price must work: only the lowest one is the price of the type.
func TestSpaceService_Update_AcceptsItsOwnPrice(t *testing.T) {
	space := activeSpace()
	space.PricePerSlot = 1800
	svc := NewSpaceService(&mockSpaceRepo{
		getByIDFn:      func(context.Context, int64) (*domain.Space, error) { return space, nil },
		getTypePriceFn: func(context.Context, string) (*float64, error) { return pesos(1500), nil },
	})
	for price, want := range map[float64]error{1800: nil, 1500: nil, 1700: ErrTypePriceDiffers, 0: ErrInvalidSpacePrice} {
		if err := svc.Update(context.Background(), 1, "Cancha", nil, &price); !errors.Is(err, want) {
			t.Errorf("price %v: got %v, want %v", price, err, want)
		}
	}
}
