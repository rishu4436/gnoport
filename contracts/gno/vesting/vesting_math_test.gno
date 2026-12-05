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
