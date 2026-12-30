package repository_test

import (
	"context"
	"sync"
	"testing"
	"time"

	"H1-canchas/internal/domain"
	"H1-canchas/internal/repository"
	"H1-canchas/pkg/database"
)

var padelAt18 = domain.TypeSlot{SpaceType: domain.SpaceTypePadel, StartTime: "18:00:00", EndTime: "19:00:00"}

// seedTypedSpace creates a space with one slot per given {start, end}. The
// labels differ between spaces, as an admin may have typed them.
func seedTypedSpace(t *testing.T, spaceType string, price float64, times ...[2]string) int64 {
	t.Helper()
	var id int64
	if err := testDB.QueryRow(`INSERT INTO spaces (name, type, price_per_slot) VALUES ('Test', $1, $2) RETURNING id`, spaceType, price).Scan(&id); err != nil {
		t.Fatalf("seedTypedSpace: %v", err)
	}
	for _, tm := range times {
		if _, err := testDB.Exec(`INSERT INTO space_slots (space_id, label, start_time, end_time) VALUES ($1, $2 || ' (' || $1::bigint || ')', $3, $4)`,
			id, tm[0], tm[0], tm[1]); err != nil {
			t.Fatalf("seedTypedSpace: slot: %v", err)
		}
	}
	return id
}

func exec(t *testing.T, query string, args ...any) {
	t.Helper()
	if _, err := testDB.Exec(query, args...); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
}

func count(t *testing.T, query string, args ...any) int {
	t.Helper()
	var n int
	if err := testDB.Get(&n, query, args...); err != nil {
		t.Fatalf("%s: %v", query, err)
	}
	return n
}

var at18, at19 = [2]string{"18:00", "19:00"}, [2]string{"19:00", "20:00"}

func book(t *testing.T, userID int64, slot domain.TypeSlot, date time.Time) (*domain.Booking, bool) {
	t.Helper()
	b := newPendingBooking(0, 0, userID)
	b.BookingDate, b.Status = date, domain.BookingStatusConfirmed
	ok, err := repository.NewBookingRepository(testDB).CreateInFreeSpace(context.Background(), b, slot)
	if err != nil {
		t.Fatalf("CreateInFreeSpace: %v", err)
	}
	return b, ok
}

func availability(t *testing.T, spaceType string, date time.Time) map[string]bool {
	t.Helper()
	slots, err := repository.NewBookingRepository(testDB).GetTypeAvailability(context.Background(), spaceType, date)
	if err != nil {
		t.Fatalf("GetTypeAvailability: %v", err)
	}
	out := map[string]bool{}
	for _, s := range slots {
		if _, dup := out[s.StartTime]; dup {
			t.Errorf("time %s appears twice", s.StartTime)
		}
		out[s.StartTime] = s.Available
	}
	return out
}

func TestByType_AvailableUntilTheLastSpaceIsTaken(t *testing.T) {
	truncateAll(t)
	userID := seedUser(t)
	first := seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18, at19)
	second := seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18, at19)
	seedTypedSpace(t, domain.SpaceTypeQuincho, 9000, [2]string{"21:00", "24:00"})

	// Not in the pool: another time only, a slot without time, inactive ones.
	inactive := seedTypedSpace(t, domain.SpaceTypePadel, 1, at18)
	exec(t, `UPDATE spaces SET is_active = false WHERE id = $1`, inactive)
	seedSlot(t, first)

	b1, ok1 := book(t, userID, padelAt18, tomorrow())
	if !ok1 || b1.SpaceID != first {
		t.Fatalf("first booking: ok=%v space=%d, want space %d", ok1, b1.SpaceID, first)
	}
	if got := availability(t, domain.SpaceTypePadel, tomorrow()); len(got) != 2 || !got["18:00:00"] {
		t.Errorf("one space left: got %v, want 18:00 available", got)
	}

	b2, ok2 := book(t, userID, padelAt18, tomorrow())
	if !ok2 || b2.SpaceID != second {
		t.Fatalf("second booking: ok=%v space=%d, want space %d", ok2, b2.SpaceID, second)
	}
	if _, ok := book(t, userID, padelAt18, tomorrow()); ok {
		t.Error("third booking got a space, want none left")
	}

	if got := availability(t, domain.SpaceTypePadel, tomorrow()); got["18:00:00"] || !got["19:00:00"] {
		t.Errorf("full time: got %v, want only 19:00 available", got)
	}
	if got := availability(t, domain.SpaceTypePadel, tomorrow().AddDate(0, 0, 1)); !got["18:00:00"] {
		t.Error("the next day must not be affected")
	}
	if got := availability(t, domain.SpaceTypeQuincho, tomorrow()); len(got) != 1 || !got["21:00:00"] {
		t.Errorf("quincho: got %v", got)
	}

	// A cancelled booking gives the time back.
	exec(t, `UPDATE bookings SET status = 'cancelled' WHERE id = $1`, b1.ID)
	if got := availability(t, domain.SpaceTypePadel, tomorrow()); !got["18:00:00"] {
		t.Error("18:00 must be available again after a cancellation")
	}
}

func TestByType_EndOfDaySlot(t *testing.T) {
	truncateAll(t)
	seedTypedSpace(t, domain.SpaceTypeQuincho, 9000, [2]string{"21:00", "24:00"})
	night := domain.TypeSlot{SpaceType: domain.SpaceTypeQuincho, StartTime: "21:00:00", EndTime: "24:00:00"}

	slots, err := repository.NewBookingRepository(testDB).GetTypeAvailability(context.Background(), domain.SpaceTypeQuincho, tomorrow())
	if err != nil || len(slots) != 1 || slots[0].EndTime != "24:00:00" {
		t.Fatalf("got %+v, err %v", slots, err)
	}
	if _, ok := book(t, seedUser(t), night, tomorrow()); !ok {
		t.Error("the night slot could not be booked")
	}
}

func TestByType_ExpiredHoldFreesTheSpace(t *testing.T) {
	truncateAll(t)
	userID := seedUser(t)
	seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18)
	held, _ := book(t, userID, padelAt18, tomorrow())

	exec(t, `UPDATE bookings SET status = 'pending', expires_at = now() + interval '5 minutes' WHERE id = $1`, held.ID)
	if availability(t, domain.SpaceTypePadel, tomorrow())["18:00:00"] {
		t.Error("a hold that is still valid must take the time")
	}
	if _, ok := book(t, userID, padelAt18, tomorrow()); ok {
		t.Error("booked over a hold that is still valid")
	}

	exec(t, `UPDATE bookings SET expires_at = now() - interval '1 minute' WHERE id = $1`, held.ID)
	if !availability(t, domain.SpaceTypePadel, tomorrow())["18:00:00"] {
		t.Error("an expired hold must not take the time")
	}
	if _, ok := book(t, userID, padelAt18, tomorrow()); !ok {
		t.Error("could not book over an expired hold")
	}
}

// The guarantee of the whole feature: many people at once, every space gets
// one booking and nobody who could have a space is turned away.
func TestByType_ConcurrentBookingsFillEverySpaceOnce(t *testing.T) {
	truncateAll(t)
	userID := seedUser(t)
	const spaces, people = 4, 20
	for range spaces {
		seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18)
	}

	var wg sync.WaitGroup
	var mu sync.Mutex
	got := map[int64]int{}
	for range people {
		wg.Go(func() {
			b := newPendingBooking(0, 0, userID)
			ok, err := repository.NewBookingRepository(testDB).CreateInFreeSpace(context.Background(), b, padelAt18)
			if err != nil {
				t.Errorf("CreateInFreeSpace: %v", err)
			}
			if ok {
				mu.Lock()
				got[b.SpaceID]++
				mu.Unlock()
			}
		})
	}
	wg.Wait()

	if len(got) != spaces {
		t.Errorf("%d spaces booked, want %d: %v", len(got), spaces, got)
	}
	for id, n := range got {
		if n != 1 {
			t.Errorf("space %d booked %d times", id, n)
		}
	}
}

func TestByType_Price(t *testing.T) {
	truncateAll(t)
	repo := repository.NewBookingRepository(testDB)
	ctx := context.Background()
	seedTypedSpace(t, domain.SpaceTypePadel, 1200, at18)
	seedTypedSpace(t, domain.SpaceTypePadel, 1000, at19)

	start, end := "18:00:00", "19:00:00"
	for name, times := range map[string][2]*string{"any time": {nil, nil}, "one time": {&start, &end}} {
		if p, err := repo.GetTypePrice(ctx, domain.SpaceTypePadel, times[0], times[1]); err != nil || p == nil || *p != 1000 {
			t.Errorf("%s: price = %v, err %v, want 1000", name, p, err)
		}
	}
	odd := "18:30:00"
	if p, err := repo.GetTypePrice(ctx, domain.SpaceTypePadel, &odd, &end); err != nil || p != nil {
		t.Errorf("time not offered: price = %v, err %v, want nil", p, err)
	}
	if p, err := repo.GetTypePrice(ctx, domain.SpaceTypeFutbol, nil, nil); err != nil || p != nil {
		t.Errorf("type without spaces: price = %v, err %v, want nil", p, err)
	}
}

// createTypeBatch blocks pádel from tomorrow for the given days.
func createTypeBatch(t *testing.T, staffID int64, days int, all bool, slot *domain.TypeSlot) (*domain.BookingBatch, []time.Time, []time.Time) {
	t.Helper()
	spaceType := domain.SpaceTypePadel
	batch := &domain.BookingBatch{
		Type: domain.BatchTypeMaintenance, SpaceType: &spaceType, AllSpaces: all,
		StartDate: tomorrow(), EndDate: tomorrow().AddDate(0, 0, days-1),
		Reason: "Pintura", CreatedBy: staffID, Status: domain.BatchStatusActive,
	}
	if slot != nil {
		batch.StartTime, batch.EndTime = &slot.StartTime, &slot.EndTime
	}
	var dates []time.Time
	for i := range days {
		dates = append(dates, tomorrow().AddDate(0, 0, i))
	}
	done, skipped, err := repository.NewBookingBatchRepository(testDB).CreateByType(context.Background(), batch,
		domain.TypeBatchBookings{Dates: dates, CustomerName: "Mantenimiento", CustomerPhone: "-", TotalPrice: 1000, DepositAmount: 150, BalanceAmount: 850})
	if err != nil {
		t.Errorf("CreateByType: %v", err)
	}
	return batch, done, skipped
}

func TestByType_BatchOneSpace(t *testing.T) {
	truncateAll(t)
	staffID := seedUser(t)
	seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18, at19)
	seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18, at19)
	// Tomorrow at 18 is full; the day after has one space left.
	book(t, staffID, padelAt18, tomorrow())
	book(t, staffID, padelAt18, tomorrow())
	book(t, staffID, padelAt18, tomorrow().AddDate(0, 0, 1))

	batch, done, skipped := createTypeBatch(t, staffID, 3, false, &padelAt18)

	if len(done) != 2 || len(skipped) != 1 || !skipped[0].Equal(tomorrow()) {
		t.Fatalf("done %v, skipped %v; want tomorrow skipped and two done", done, skipped)
	}
	if n := count(t, `SELECT count(*) FROM bookings WHERE batch_id = $1 AND status = 'confirmed' AND total_price = 1000 AND deposit_amount = 150 AND balance_amount = 850`, batch.ID); n != 2 {
		t.Errorf("%d bookings, want one per free date (2)", n)
	}
	if !availability(t, domain.SpaceTypePadel, tomorrow().AddDate(0, 0, 2))["18:00:00"] {
		t.Error("blocking one space must leave the other available")
	}
}

func TestByType_BatchAllSpacesWholeDay(t *testing.T) {
	truncateAll(t)
	staffID := seedUser(t)
	seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18, at19)
	seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18, at19)
	quincho := seedTypedSpace(t, domain.SpaceTypeQuincho, 9000, at18)
	customer, _ := book(t, staffID, padelAt18, tomorrow())

	batch, done, skipped := createTypeBatch(t, staffID, 2, true, nil)

	// 2 days x 2 times: tomorrow at 18 had a customer, so it is reported.
	if len(done) != 3 || len(skipped) != 1 || !skipped[0].Equal(tomorrow()) {
		t.Fatalf("done %v, skipped %v", done, skipped)
	}
	if n := count(t, `SELECT count(*) FROM bookings WHERE batch_id = $1`, batch.ID); n != 7 {
		t.Errorf("%d bookings, want 7 (2 days x 2 times x 2 spaces, minus the customer's)", n)
	}
	for d := range 2 {
		for at, free := range availability(t, domain.SpaceTypePadel, tomorrow().AddDate(0, 0, d)) {
			if free {
				t.Errorf("day %d at %s is still available", d, at)
			}
		}
	}
	if n := count(t, `SELECT count(*) FROM bookings WHERE space_id = $1`, quincho); n != 0 {
		t.Error("the block reached another type of space")
	}
	if n := count(t, `SELECT count(*) FROM bookings WHERE id = $1 AND status = 'confirmed' AND batch_id IS NULL`, customer.ID); n != 1 {
		t.Error("the customer's booking changed")
	}
}

func TestByType_BatchIsListedAndCancelled(t *testing.T) {
	truncateAll(t)
	staffID := seedUser(t)
	seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18)
	batch, _, _ := createTypeBatch(t, staffID, 1, true, &padelAt18)
	repo := repository.NewBookingBatchRepository(testDB)

	list, err := repo.GetAllDetailed(context.Background(), nil)
	if err != nil || len(list) != 1 {
		t.Fatalf("list = %+v, err %v", list, err)
	}
	if got := list[0]; got.SpaceID != nil || got.SpaceName != nil || got.SpaceType != domain.SpaceTypePadel || !got.AllSpaces || *got.StartTime != "18:00:00" || *got.EndTime != "19:00:00" {
		t.Errorf("listed batch = %+v", got)
	}
	if got, err := repo.GetByID(context.Background(), batch.ID); err != nil || *got.SpaceType != domain.SpaceTypePadel {
		t.Errorf("GetByID = %+v, err %v", got, err)
	}

	if _, err := repository.NewBookingRepository(testDB).CancelFutureByBatch(context.Background(), batch.ID, tomorrow()); err != nil {
		t.Fatal(err)
	}
	if !availability(t, domain.SpaceTypePadel, tomorrow())["18:00:00"] {
		t.Error("cancelling the batch must free the time")
	}
}

// A batch and customers booking the same times at once: no space is booked
// twice and the batch still gets a space on each date that had one.
func TestByType_BatchAgainstConcurrentBookings(t *testing.T) {
	truncateAll(t)
	staffID := seedUser(t)
	for range 3 {
		seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18)
	}
	const days = 10

	var wg sync.WaitGroup
	for d := range days {
		for range 2 {
			wg.Go(func() {
				b := newPendingBooking(0, 0, staffID)
				b.BookingDate = tomorrow().AddDate(0, 0, d)
				if ok, err := repository.NewBookingRepository(testDB).CreateInFreeSpace(context.Background(), b, padelAt18); err != nil || !ok {
					t.Errorf("customer on day %d: ok=%v err=%v", d, ok, err)
				}
			})
		}
	}
	batch, done, skipped := createTypeBatch(t, staffID, days, false, &padelAt18)
	wg.Wait()

	if len(done) != days || len(skipped) != 0 {
		t.Errorf("done %d, skipped %d; want %d and 0", len(done), len(skipped), days)
	}
	if n := count(t, `SELECT count(*) FROM bookings WHERE batch_id = $1`, batch.ID); n != days {
		t.Errorf("%d batch bookings, want %d", n, days)
	}
	if n := count(t, `SELECT count(*) FROM bookings`); n != days*3 {
		t.Errorf("%d bookings, want %d", n, days*3)
	}
}

// Booking a given space that someone else just took is a known error, not a
// generic one.
func TestBookingRepo_Create_DuplicateIsTyped(t *testing.T) {
	truncateAll(t)
	repo := repository.NewBookingRepository(testDB)
	userID, spaceID := seedUser(t), seedSpace(t)
	slotID := seedSlot(t, spaceID)
	createBooking(t, repo, newPendingBooking(spaceID, slotID, userID))

	tx, err := repo.BeginTx(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if _, err := repo.Create(context.Background(), tx, newPendingBooking(spaceID, slotID, userID)); err != domain.ErrDuplicateBooking {
		t.Errorf("err = %v, want ErrDuplicateBooking", err)
	}
}

// Two batches over the same dates while customers hold some of them: both must
// finish. A batch that goes back to an earlier date after booking a later one
// would wait for the other batch while the other waits for it (deadlock).
func TestByType_TwoBatchesAtOnceDoNotDeadlock(t *testing.T) {
	truncateAll(t)
	staffID := seedUser(t)
	first := seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18)
	for range 3 {
		seedTypedSpace(t, domain.SpaceTypePadel, 1000, at18)
	}
	var slotID int64
	if err := testDB.Get(&slotID, `SELECT id FROM space_slots WHERE space_id = $1`, first); err != nil {
		t.Fatal(err)
	}

	// Two customers are booking the first space, on the first and third day.
	repo := repository.NewBookingRepository(testDB)
	hold := func(day int) database.Tx {
		tx, err := repo.BeginTx(context.Background())
		if err != nil {
			t.Fatal(err)
		}
		b := newPendingBooking(first, slotID, staffID)
		b.BookingDate = tomorrow().AddDate(0, 0, day)
		if _, err := repo.Create(context.Background(), tx, b); err != nil {
			t.Fatal(err)
		}
		return tx
	}
	firstDay, thirdDay := hold(0), hold(2)

	var wg sync.WaitGroup
	startBatch := func() {
		wg.Go(func() {
			if _, done, skipped := createTypeBatch(t, staffID, 5, false, &padelAt18); len(done) != 5 || len(skipped) != 0 {
				t.Errorf("done %d, skipped %d; want 5 and 0", len(done), len(skipped))
			}
		})
		time.Sleep(300 * time.Millisecond) // let it reach the held date
	}
	startBatch()
	if err := firstDay.Commit(); err != nil {
		t.Fatal(err)
	}
	time.Sleep(300 * time.Millisecond)
	startBatch()
	if err := thirdDay.Commit(); err != nil {
		t.Fatal(err)
	}
	wg.Wait()
}
