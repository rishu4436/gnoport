package vesting_math

import "testing"

func TestCliffAndLinear(t *testing.T) {
	start := int64(1_000)
	got, err := Vested(1000, start, 100, 1000, start+50)
	if err != nil || got != 0 {
		t.Fatalf("cliff: %d %v", got, err)
	}
	got, err = Vested(1000, start, 100, 1000, start+500)
	if err != nil || got != 500 {
		t.Fatalf("mid: %d %v", got, err)
	}
	got, err = Vested(1000, start, 100, 1000, start+1000)
	if err != nil || got != 1000 {
		t.Fatalf("end: %d %v", got, err)
	}
	_, err = Claimable(1000, 1001, start, 0, 1000, start+1000)
	if err == nil {
		t.Fatal("expected inconsistent claim to fail")
	}
}

func TestInvalidSchedule(t *testing.T) {
	_, err := Vested(100, 1_000, 500, 100, 2_000)
	if err == nil {
		t.Fatal("expected cliff past duration to fail")
	}
	_, err = Vested(-1, 0, 0, 10, 10)
	if err == nil {
		t.Fatal("expected a negative total to fail")
	}
	_, err = Vested(0, 0, 0, 0, 0)
	if err == nil {
		t.Fatal("expected a zero duration to fail")
	}
	start := int64(1_000)
	got, err := Vested(1000, start, 0, 1000, start-1)
	if err != nil || got != 0 {
		t.Fatalf("before start: %d %v", got, err)
	}
}

func TestVestingOverflow(t *testing.T) {
	_, err := Vested(3074457345618258603, 0, 0, 10, 3)
	if err == nil {
		t.Fatal("expected the multiplication guard to fail")
	}
}
