package repository_test

import (
	"context"
	"database/sql"
	"errors"
	"sync"
	"testing"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/repository"
)

func TestSpaceRepo_Create_ReturnsID(t *testing.T) {
	truncateAll(t)
	repo := repository.NewSpaceRepository(testDB)

	space := &domain.Space{Name: "Padel Norte", Type: domain.SpaceTypePadel, PricePerSlot: 1500.0}
	id, err := repo.Create(context.Background(), space)

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if id <= 0 {
		t.Errorf("expected positive ID, got %d", id)
	}
}

func TestSpaceRepo_GetAll_Empty(t *testing.T) {
	truncateAll(t)
	repo := repository.NewSpaceRepository(testDB)

	spaces, err := repo.GetAll(context.Background())

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(spaces) != 0 {
		t.Errorf("expected empty slice, got %d items", len(spaces))
	}
}

func TestSpaceRepo_GetAll_OnlyActive(t *testing.T) {
	truncateAll(t)
	repo := repository.NewSpaceRepository(testDB)

	// Insert two active spaces then deactivate one.
	id1, _ := repo.Create(context.Background(), &domain.Space{Name: "A", Type: domain.SpaceTypePadel, PricePerSlot: 1000})
	_, _ = repo.Create(context.Background(), &domain.Space{Name: "B", Type: domain.SpaceTypePadel, PricePerSlot: 1000})
	_ = repo.Deactivate(context.Background(), id1)

	spaces, err := repo.GetAll(context.Background())

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(spaces) != 1 {
		t.Errorf("expected 1 active space, got %d", len(spaces))
	}
	if spaces[0].Name != "B" {
		t.Errorf("expected space B, got %q", spaces[0].Name)
	}
}

func TestSpaceRepo_GetByID_Found(t *testing.T) {
	truncateAll(t)
	repo := repository.NewSpaceRepository(testDB)

	id, _ := repo.Create(context.Background(), &domain.Space{Name: "Futbol Sur", Type: domain.SpaceTypeFutbol, PricePerSlot: 2000})

	got, err := repo.GetByID(context.Background(), id)

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got == nil {
		t.Fatal("expected space, got nil")
	}
	if got.Name != "Futbol Sur" {
		t.Errorf("got name %q, want %q", got.Name, "Futbol Sur")
	}
}

func TestSpaceRepo_GetByID_NotFound(t *testing.T) {
	truncateAll(t)
	repo := repository.NewSpaceRepository(testDB)

	got, err := repo.GetByID(context.Background(), 99999)

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if got != nil {
		t.Errorf("expected nil, got %+v", got)
	}
}

func TestSpaceRepo_CreateSlot_ReturnsID(t *testing.T) {
	truncateAll(t)
	repo := repository.NewSpaceRepository(testDB)

	spaceID := seedSpace(t)
	slot := &domain.SpaceSlot{SpaceID: spaceID, Label: "09:00 - 10:00"}
	id, err := repo.CreateSlot(context.Background(), slot)

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if id <= 0 {
		t.Errorf("expected positive ID, got %d", id)
	}
}

func TestSpaceRepo_GetSlotsBySpaceID_ReturnsActiveSlots(t *testing.T) {
	truncateAll(t)
	repo := repository.NewSpaceRepository(testDB)

	spaceID := seedSpace(t)
	_, _ = repo.CreateSlot(context.Background(), &domain.SpaceSlot{SpaceID: spaceID, Label: "08:00 - 09:00"})
	_, _ = repo.CreateSlot(context.Background(), &domain.SpaceSlot{SpaceID: spaceID, Label: "09:00 - 10:00"})

	slots, err := repo.GetSlotsBySpaceID(context.Background(), spaceID)

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(slots) != 2 {
		t.Errorf("expected 2 slots, got %d", len(slots))
	}
}

func TestSpaceRepo_GetSlotsBySpaceID_EmptyForUnknownSpace(t *testing.T) {
	truncateAll(t)
	repo := repository.NewSpaceRepository(testDB)

	slots, err := repo.GetSlotsBySpaceID(context.Background(), 99999)

	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if len(slots) != 0 {
		t.Errorf("expected empty slice, got %d items", len(slots))
	}
}

func TestSpaceRepo_Deactivate_Success(t *testing.T) {
	truncateAll(t)
	repo := repository.NewSpaceRepository(testDB)

	id, _ := repo.Create(context.Background(), &domain.Space{Name: "Quincho Eventos", Type: domain.SpaceTypeQuincho, PricePerSlot: 500})

	if err := repo.Deactivate(context.Background(), id); err != nil {
		t.Fatalf("unexpected error: %v", err)
	}

	got, _ := repo.GetByID(context.Background(), id)
	if got == nil || got.IsActive {
		t.Errorf("expected space to be inactive")
	}
}

func TestSpaceRepo_Deactivate_NotFound(t *testing.T) {
	truncateAll(t)
	repo := repository.NewSpaceRepository(testDB)

	err := repo.Deactivate(context.Background(), 99999)

	if !errors.Is(err, sql.ErrNoRows) {
		t.Errorf("expected sql.ErrNoRows, got %v", err)
	}
}

func TestSpaceRepo_TypePrice_IsOneForTheWholeType(t *testing.T) {
	truncateAll(t)
	ctx := context.Background()
	repo := repository.NewSpaceRepository(testDB)

	if p, err := repo.GetTypePrice(ctx, domain.SpaceTypePadel); err != nil || p != nil {
		t.Fatalf("no spaces: got %v, %v", p, err)
	}
	if found, err := repo.SetTypePrice(ctx, domain.SpaceTypePadel, 500); err != nil || found {
		t.Fatalf("no spaces: got found %v, %v", found, err)
	}

	create := func(spaceType string, price float64) int64 {
		id, err := repo.Create(ctx, &domain.Space{Name: "X", Type: spaceType, PricePerSlot: price})
		if err != nil {
			t.Fatal(err)
		}
		return id
	}
	// Inserted straight into the table: Create would never let the prices differ.
	a, b := seedTypedSpace(t, domain.SpaceTypePadel, 1500), seedTypedSpace(t, domain.SpaceTypePadel, 1200)
	gone, other := seedTypedSpace(t, domain.SpaceTypePadel, 100), create(domain.SpaceTypeQuincho, 9000)
	if err := repo.Deactivate(ctx, gone); err != nil {
		t.Fatal(err)
	}

	if p, err := repo.GetTypePrice(ctx, domain.SpaceTypePadel); err != nil || p == nil || *p != 1200 {
		t.Fatalf("lowest active price: got %v, %v", p, err)
	}
	if found, err := repo.SetTypePrice(ctx, domain.SpaceTypePadel, 2000.5); err != nil || !found {
		t.Fatalf("got found %v, %v", found, err)
	}
	for id, want := range map[int64]float64{a: 2000.5, b: 2000.5, gone: 100, other: 9000} {
		s, err := repo.GetByID(ctx, id)
		if err != nil || s == nil || s.PricePerSlot != want {
			t.Errorf("space %d: got %+v, %v, want price %v", id, s, err, want)
		}
	}

	// Editing a space keeps its price.
	if err := repo.Update(ctx, a, "Y", nil); err != nil {
		t.Fatal(err)
	}
	if s, _ := repo.GetByID(ctx, a); s.Name != "Y" || s.PricePerSlot != 2000.5 {
		t.Errorf("after editing: %+v", s)
	}
}

func TestSpaceRepo_Create_TakesThePriceOfItsType(t *testing.T) {
	truncateAll(t)
	ctx := context.Background()
	repo := repository.NewSpaceRepository(testDB)

	for i, sent := range []float64{1500, 999} {
		id, err := repo.Create(ctx, &domain.Space{Name: "X", Type: domain.SpaceTypePadel, PricePerSlot: sent})
		if err != nil {
			t.Fatal(err)
		}
		if s, _ := repo.GetByID(ctx, id); s.PricePerSlot != 1500 {
			t.Errorf("space %d: price %v, want 1500", i+1, s.PricePerSlot)
		}
		if i == 1 {
			// An inactive space does not set the price of its type.
			exec(t, `UPDATE spaces SET is_active = false`)
		}
	}
	id, err := repo.Create(ctx, &domain.Space{Name: "X", Type: domain.SpaceTypePadel, PricePerSlot: 2000})
	if err != nil {
		t.Fatal(err)
	}
	if s, _ := repo.GetByID(ctx, id); s.PricePerSlot != 2000 {
		t.Errorf("only inactive ones left: price %v, want 2000", s.PricePerSlot)
	}
}

// Spaces created while the price of their type changes: whoever goes first,
// all of them end up with the same price.
func TestSpaceRepo_CreateWhileThePriceChanges(t *testing.T) {
	ctx := context.Background()
	repo := repository.NewSpaceRepository(testDB)
	for round := range 8 {
		truncateAll(t)
		seedTypedSpace(t, domain.SpaceTypePadel, 1500)

		var wg sync.WaitGroup
		for range 4 {
			wg.Go(func() {
				// 1500 is what the service read before the change.
				if _, err := repo.Create(ctx, &domain.Space{Name: "X", Type: domain.SpaceTypePadel, PricePerSlot: 1500}); err != nil {
					t.Error(err)
				}
			})
		}
		wg.Go(func() {
			if found, err := repo.SetTypePrice(ctx, domain.SpaceTypePadel, 2000); err != nil || !found {
				t.Errorf("found %v, err %v", found, err)
			}
		})
		wg.Wait()

		if n := count(t, `SELECT count(*) FROM spaces WHERE price_per_slot <> 2000`); n != 0 {
			t.Fatalf("round %d: %d spaces kept the old price", round, n)
		}
	}
}
